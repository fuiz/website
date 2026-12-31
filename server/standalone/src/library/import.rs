//! Fills the library from a copy of its repository on this computer, without asking GitLab for
//! thousands of files.

use std::{
    collections::HashMap,
    error::Error,
    fs,
    path::Path,
    process::Command,
    sync::atomic::{AtomicUsize, Ordering},
};

use ::library::{Broken, Import, import, is_quiz};
use futures_util::{StreamExt, stream};

/// Most of the time goes into reading and writing files.
const AT_ONCE: usize = 8;

/// The commits that changed a quiz.
struct History {
    last_commit: String,
    first: String,
    last: String,
}

fn git(repository: &Path, arguments: &[&str]) -> Option<String> {
    let output = Command::new("git")
        .arg("-C")
        .arg(repository)
        .args(arguments)
        .output()
        .ok()?;
    let is_done = output.status.success();
    is_done.then(|| String::from_utf8_lossy(&output.stdout).into_owned())
}

/// The history of every quiz, by its id, as that stays the same when it is moved.
fn histories(repository: &Path) -> HashMap<String, History> {
    // Newest first: a line with the commit and its date, and one for each file
    let log = [
        "log",
        "--format=%H %cI",
        "--name-only",
        "--no-renames",
        "--",
        "*config.toml",
    ];
    let log = git(repository, &log).unwrap_or_default();
    let mut histories: HashMap<String, History> = HashMap::new();
    let mut commit = ("", "");
    for line in log.lines() {
        if let Some(directory) = line.strip_suffix("/config.toml") {
            let id = directory.rsplit('/').next().unwrap_or(directory);
            let (sha, date) = commit;
            let history = histories.entry(id.to_owned()).or_insert_with(|| History {
                last_commit: sha.to_owned(),
                first: String::new(),
                last: date.to_owned(),
            });
            date.clone_into(&mut history.first);
        } else if let Some(next) = line.split_once(' ') {
            commit = next;
        }
    }
    histories
}

/// The hash of every directory.
fn trees(repository: &Path) -> HashMap<String, String> {
    let list = git(repository, &["ls-tree", "-r", "-d", "HEAD"]).unwrap_or_default();
    let trees = list.lines().filter_map(|line| {
        // `040000 tree <hash>\t<path>`
        let (about, path) = line.split_once('\t')?;
        Some((path.to_owned(), about.rsplit(' ').next()?.to_owned()))
    });
    trees.collect()
}

/// Every quiz in a directory, and in those in it.
fn quizzes(repository: &Path, within: &str) -> std::io::Result<Vec<String>> {
    let mut found = Vec::new();
    for entry in fs::read_dir(repository.join(within))? {
        let entry = entry?;
        let name = entry.file_name().to_string_lossy().into_owned();
        if !entry.file_type()?.is_dir() || name.starts_with('.') {
            continue;
        }
        let is_quiz = is_quiz(&name);
        let path = if within.is_empty() {
            name
        } else {
            format!("{within}/{name}")
        };
        if is_quiz {
            found.push(path);
        } else {
            found.extend(quizzes(repository, &path)?);
        }
    }
    found.sort();
    Ok(found)
}

/// Puts every quiz of a repository into the library, or the first few.
pub async fn everything(repository: &Path, limit: Option<usize>) -> Result<(), Box<dyn Error>> {
    let computer = super::computer()?;
    let histories = histories(repository);
    let trees = trees(repository);
    let mut quizzes = quizzes(repository, "")?;
    quizzes.truncate(limit.unwrap_or(usize::MAX));

    let read = |path: &str| match fs::read(repository.join(path)) {
        Ok(bytes) => Ok(Some(bytes.into())),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(error) => Err(Broken::new(error)),
    };
    let (done, failed) = (AtomicUsize::new(0), AtomicUsize::new(0));
    let imports = stream::iter(&quizzes).for_each_concurrent(AT_ONCE, async |directory| {
        let Ok(config) = fs::read_to_string(repository.join(directory).join("config.toml")) else {
            return;
        };
        let id = directory.rsplit('/').next().unwrap_or(directory);
        let history = histories.get(id);
        let quiz = Import {
            directory,
            config: &config,
            commit: history.map(|history| history.last_commit.clone()),
            tree: trees.get(directory).cloned(),
            dates: history.map(|history| (history.first.clone(), history.last.clone())),
        };
        if let Err(error) = import(&computer, quiz, read).await {
            failed.fetch_add(1, Ordering::Relaxed);
            eprintln!("{directory}: {error}");
        } else if done.fetch_add(1, Ordering::Relaxed) % 1000 == 999 {
            println!("{} imported", done.load(Ordering::Relaxed));
        }
    });
    imports.await;
    println!("{} imported, {} failed", done.into_inner(), failed.into_inner());
    Ok(())
}
