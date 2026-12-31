//! Keeps the library like its Git repository, in tasks small enough for one request each.
//!
//! A push leads to a task for each quiz it touched. Once a day, in case one was missed, there is a
//! full sync: it lists the repository's directories a page at a time, and takes over the quizzes
//! that are different. Every quiz it comes across is marked as seen. Its pages are written down as
//! they are found, before the page that led to them is marked done. So once none is left, however
//! the queue ordered or repeated them, everything was listed, and the quizzes that weren't seen
//! are looked at once more, one by one. Those that are really gone are removed.

use std::{collections::HashMap, time::Duration};

use bytes::Bytes;
use futures_util::{StreamExt, stream};
use serde::{Deserialize, Serialize};
use thiserror::Error;
use uuid::Uuid;

use crate::{
    Broken, Host, Statement, Value,
    gitlab::{self, Commit, GitLab},
    paths::{CONFIG, directories_of, id_of, is_quiz},
    quiz_sync::{self, Files, Version, known},
    time,
};

/// Quizzes in a task. GitLab gives this many files at once.
const TOGETHER: usize = 25;

/// How many of those are worked on at the same time.
const AT_ONCE: usize = 5;

/// A push that touches more quizzes than this leads to a full sync, which is a single task. GitLab
/// doesn't wait long enough for thousands to be queued.
const MANY: usize = 200;

/// D1 takes up to a hundred values in a statement.
const VALUES: usize = 90;

/// How long to wait before a task that failed is tried again, in seconds.
const WAIT: u64 = 10 * 60;

/// The longest that a queue on Cloudflare is asked to wait.
const LONGEST_WAIT: u64 = 60 * 60;

/// Why a task failed. It is tried again later.
#[derive(Debug, Error)]
pub enum Error {
    /// The server around the library has a problem
    #[error("{0}")]
    Broken(#[from] Broken),
    /// GitLab has one
    #[error("{0}")]
    GitLab(#[from] gitlab::Error),
    /// The quiz has one
    #[error("it isn't TOML: {0}")]
    Toml(#[from] toml::de::Error),
    /// The quiz has another one
    #[error("{0}")]
    Odd(&'static str),
}

impl Error {
    /// Whether GitLab only wants to be left alone for a while.
    pub fn is_too_many(&self) -> bool {
        matches!(self, Self::GitLab(gitlab::Error::TooMany { .. }))
    }

    /// How long to wait before it is tried again.
    pub fn wait(&self) -> Duration {
        let seconds = match self {
            Self::GitLab(gitlab::Error::TooMany { seconds }) => *seconds,
            _ => WAIT,
        };
        Duration::from_secs(seconds.min(LONGEST_WAIT))
    }
}

/// Something to do for the library. These wait in a queue as JSON.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum Task {
    /// Take over one quiz
    #[serde(rename = "fuiz")]
    Quiz(QuizTask),
    /// Take over several quizzes, whose files are read at once
    #[serde(rename = "fuizzes")]
    Quizzes {
        /// The version of the repository they are in
        commit_sha: String,
        /// No more than GitLab gives at once
        fuizzes: Vec<QuizTask>,
    },
    /// Look for quizzes in a directory of the repository
    List(ListTask),
    /// Look at every quiz that a full sync hasn't seen
    Sweep {
        /// Which full sync
        sync_id: String,
    },
}

/// A quiz to take over.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct QuizTask {
    /// Its directory
    pub path: String,
    /// The version of the repository to take it from, or the latest
    pub commit_sha: Option<String>,
    /// When that was
    pub commit_date: Option<String>,
    /// The hash of its directory. It is left alone if it had that already
    pub tree_sha: Option<String>,
    /// Do it even if nothing changed
    #[serde(default)]
    pub force: bool,
    /// Other directories that changed at the same time and are named the same. If there is nothing
    /// in this one anymore, the quiz has moved there
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub same_id: Vec<String>,
    /// The full sync that has seen it
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sync_id: Option<String>,
}

/// A page of a directory to look through.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ListTask {
    /// The directory, or nothing for all of the repository
    pub path: String,
    /// From 1
    pub page: u32,
    /// The version of the repository
    pub commit_sha: String,
    /// When that was
    pub commit_date: String,
    /// Take over quizzes that didn't change as well
    pub force: bool,
    /// Which full sync it belongs to
    pub sync_id: String,
}

impl ListTask {
    fn everything(commit_sha: String, commit_date: String, force: bool) -> Self {
        let sync_id = Uuid::from_bytes(server_common::random()).to_string();
        Self {
            path: String::new(),
            page: 1,
            commit_sha,
            commit_date,
            force,
            sync_id,
        }
    }

    /// What this page is written down as.
    fn name(&self) -> String {
        format!("{}#{}", self.path, self.page)
    }
}

/// Starts a full sync, from the latest version there is.
pub(crate) async fn everything<H: Host>(gitlab: &GitLab<'_, H>, force: bool) -> Result<Task, gitlab::Error> {
    let Commit { id, date } = gitlab.latest().await?;
    Ok(Task::List(ListTask::everything(id, time::write(date), force)))
}

/// What a commit did, as GitLab tells of a push.
#[derive(Debug, Clone, Default, Deserialize)]
pub(crate) struct PushedCommit {
    timestamp: String,
    added: Vec<String>,
    modified: Vec<String>,
    removed: Vec<String>,
}

impl PushedCommit {
    pub(crate) fn paths(&self) -> impl Iterator<Item = &String> {
        [&self.added, &self.modified, &self.removed].into_iter().flatten()
    }
}

/// What to do about a push that changed these files and led to the commit `after`. Each quiz is
/// dated by the last commit that touched it.
pub(crate) fn pushed(files: &[String], after: &str, commits: &[PushedCommit]) -> Vec<Task> {
    let directories = directories_of(files);
    let latest = commits.last().map(|commit| commit.timestamp.clone());
    let latest = latest.unwrap_or_else(|| time::write(time::now()));
    if directories.len() > MANY {
        let everything = ListTask::everything(after.to_owned(), latest, false);
        return vec![Task::List(everything)];
    }
    let mut dates = HashMap::new();
    for commit in commits {
        for directory in directories_of(commit.paths()) {
            dates.insert(directory, &commit.timestamp);
        }
    }
    let same_id = |path: &str| {
        let others = directories.iter().filter(|other| **other != path);
        let same = others.filter(|other| id_of(other) == id_of(path));
        same.map(|&other| other.to_owned()).collect()
    };
    let tasks = directories.iter().map(|&path| {
        Task::Quiz(QuizTask {
            path: path.to_owned(),
            commit_sha: Some(after.to_owned()),
            commit_date: Some(dates.get(path).map_or(&latest, |date| date).clone()),
            tree_sha: None,
            force: true,
            same_id: same_id(path),
            sync_id: None,
        })
    });
    tasks.collect()
}

/// The library's repository at one commit.
struct At<'a, H> {
    gitlab: &'a GitLab<'a, H>,
    commit: Option<&'a str>,
}

impl<H: Host> Files for At<'_, H> {
    async fn read(&self, path: &str) -> Result<Option<Bytes>, Error> {
        Ok(self.gitlab.file(path, self.commit).await?)
    }
}

/// Does a task. Gives the tasks that come of it.
pub(crate) async fn run<H: Host>(gitlab: &GitLab<'_, H>, task: Task) -> Result<Vec<Task>, Error> {
    match task {
        Task::Quiz(task) => {
            take_over(gitlab, task, None).await?;
            Ok(Vec::new())
        }
        Task::Quizzes { commit_sha, fuizzes } => take_over_several(gitlab, &commit_sha, fuizzes).await,
        Task::List(task) => list(gitlab, task).await,
        Task::Sweep { sync_id } => sweep(gitlab.host, sync_id).await,
    }
}

/// Takes over several quizzes. One that fails is given back as a task of its own, so that it is
/// tried again without the others. Too many requests stop them all; those that are done already
/// are left alone next time.
async fn take_over_several<H: Host>(
    gitlab: &GitLab<'_, H>,
    commit: &str,
    quizzes: Vec<QuizTask>,
) -> Result<Vec<Task>, Error> {
    let config = |quiz: &QuizTask| format!("{}/{CONFIG}", quiz.path);
    let paths: Vec<_> = quizzes.iter().map(config).collect();
    let mut configs = match gitlab.texts(&paths, commit).await {
        Err(error @ gitlab::Error::TooMany { .. }) => return Err(error.into()),
        Err(error) => {
            // Then each is read on its own
            log::warn!("Several quizzes couldn't be read at once: {error}");
            HashMap::new()
        }
        Ok(configs) => configs,
    };

    let tasks = quizzes.into_iter().map(|quiz| {
        let config = configs.remove(&config(&quiz));
        async move { (take_over(gitlab, quiz.clone(), config).await, quiz) }
    });
    let tasks: Vec<_> = tasks.collect();
    let mut done = stream::iter(tasks).buffer_unordered(AT_ONCE);
    let mut failed = Vec::new();
    while let Some((result, quiz)) = done.next().await {
        match result {
            Err(error) if error.is_too_many() => return Err(error),
            Err(error) => {
                log::error!("{} is tried again on its own: {error}", quiz.path);
                failed.push(Task::Quiz(quiz));
            }
            Ok(()) => {}
        }
    }
    Ok(failed)
}

/// Takes over the quiz in a directory, or removes it if it is gone from there. Its `config` can be
/// given if it was read already.
async fn take_over<H: Host>(gitlab: &GitLab<'_, H>, task: QuizTask, config: Option<String>) -> Result<(), Error> {
    let host = gitlab.host;
    let (directory, id) = (&*task.path, id_of(&task.path));
    let seen = async || match &task.sync_id {
        Some(sync) => mark_seen(host, &[id.to_owned()], sync).await,
        None => Ok(()),
    };
    let known = known(host, id).await?;

    let same_tree = |tree| known.as_ref().is_some_and(|known| known.git_tree_sha.as_ref() == tree);
    if !task.force && task.tree_sha.is_some() && same_tree(task.tree_sha.as_ref()) {
        if known.is_some_and(|known| known.path.as_deref() != Some(directory)) {
            host.run(vec![moved(id, directory)]).await?;
        }
        return Ok(seen().await?);
    }

    // A task can wait for hours. If a newer version came first, take the latest there is
    let date = task.commit_date.as_deref().and_then(time::read);
    let last = known.as_ref().and_then(|known| time::read(&known.updated_at));
    let is_late = matches!((date, last), (Some(date), Some(last)) if last > date);
    let (commit, tree, config) = if is_late {
        (None, None, None)
    } else {
        (task.commit_sha, task.tree_sha, config)
    };

    let path = format!("{directory}/{CONFIG}");
    let config = if config.is_some() {
        config
    } else {
        let bytes = gitlab.file(&path, commit.as_deref()).await?;
        bytes.map(|bytes| String::from_utf8_lossy(&bytes).into_owned())
    };
    let Some(config) = config else {
        let is_here = known.is_none_or(|known| known.path.as_deref().unwrap_or(id) == directory);
        if is_here && task.same_id.is_empty() {
            log::warn!("{directory} is gone from the repository, and now from the library");
            quiz_sync::remove(host, id).await?;
        }
        return Ok(());
    };

    let version = if let (Some(commit), Some(date)) = (&commit, date) {
        Version {
            commit: Some(commit.clone()),
            tree,
            published: time::write(date),
            updated: time::write(date),
        }
    } else {
        let commits = gitlab.history(&path).await?;
        let (Some(last), Some(first)) = (commits.first(), commits.last()) else {
            return Err(Error::Odd("it has no history"));
        };
        let commit = known.and_then(|known| known.git_commit_sha);
        if !task.force && commit.as_ref() == Some(&last.id) {
            return Ok(seen().await?);
        }
        Version {
            commit: Some(last.id.clone()),
            tree,
            published: time::write(first.date),
            updated: time::write(last.date),
        }
    };
    let files = At {
        gitlab,
        commit: version.commit.as_deref(),
    };
    quiz_sync::put(host, &files, directory, &config, &version).await?;
    Ok(seen().await?)
}

fn moved(id: &str, directory: &str) -> Statement {
    let sql = "UPDATE fuizzes SET path = ? WHERE id = ?";
    Statement::new(sql, [directory.into(), id.into()])
}

/// A `?` for each value in a list.
fn marks(values: usize) -> String {
    vec!["?"; values].join(", ")
}

async fn mark_seen(host: &impl Host, ids: &[String], sync: &str) -> Result<(), Broken> {
    let statements = ids.chunks(VALUES).map(|ids| {
        let sql = format!("UPDATE fuizzes SET seen_in_sync = ? WHERE id IN ({})", marks(ids.len()));
        let ids = ids.iter().map(|id| Value::from(id.as_str()));
        Statement::new(sql, [sync.into()].into_iter().chain(ids))
    });
    host.run(statements.collect()).await
}

#[derive(Deserialize)]
struct State {
    id: String,
    path: Option<String>,
    git_tree_sha: Option<String>,
}

async fn states(host: &impl Host, ids: &[String]) -> Result<HashMap<String, State>, Broken> {
    let mut states = HashMap::new();
    for ids in ids.chunks(VALUES) {
        let marks = marks(ids.len());
        let sql = format!("SELECT id, path, git_tree_sha FROM fuizzes WHERE id IN ({marks})");
        let ids = ids.iter().map(|id| id.as_str().into());
        let rows: Vec<State> = host.rows(Statement::new(sql, ids)).await?;
        states.extend(rows.into_iter().map(|state| (state.id.clone(), state)));
    }
    Ok(states)
}

/// Looks through a page of a directory, for quizzes that changed and for directories that may have
/// more in them. A quiz that only moved is noted right away.
async fn list<H: Host>(gitlab: &GitLab<'_, H>, task: ListTask) -> Result<Vec<Task>, Error> {
    let host = gitlab.host;
    let (directories, more) = gitlab.directories(&task.path, task.page, &task.commit_sha).await?;
    let (quizzes, groups): (Vec<_>, Vec<_>) = directories
        .into_iter()
        .partition(|directory| is_quiz(id_of(&directory.path)));

    let next = more.then(|| ListTask {
        page: task.page + 1,
        ..task.clone()
    });
    let groups = groups.into_iter().filter(|group| !id_of(&group.path).starts_with('.'));
    let groups = groups.map(|group| ListTask {
        path: group.path,
        page: 1,
        ..task.clone()
    });
    let pages: Vec<_> = next.into_iter().chain(groups).collect();

    let ids: Vec<_> = quizzes.iter().map(|quiz| id_of(&quiz.path).to_owned()).collect();
    mark_seen(host, &ids, &task.sync_id).await?;
    let states = states(host, &ids).await?;
    let mut have_moved = Vec::new();
    let mut changed = Vec::new();
    for quiz in quizzes {
        let state = states.get(id_of(&quiz.path));
        let state = state.filter(|state| state.git_tree_sha.as_ref() == Some(&quiz.hash));
        if let Some(state) = state.filter(|_| !task.force) {
            if state.path.as_ref() != Some(&quiz.path) {
                have_moved.push(moved(&state.id, &quiz.path));
            }
            continue;
        }
        changed.push(QuizTask {
            path: quiz.path,
            commit_sha: Some(task.commit_sha.clone()),
            commit_date: Some(task.commit_date.clone()),
            tree_sha: Some(quiz.hash),
            force: task.force,
            same_id: Vec::new(),
            sync_id: Some(task.sync_id.clone()),
        });
    }
    host.run(have_moved).await?;

    let is_last = finish_page(host, &task, &pages).await?;
    let changed = changed.chunks(TOGETHER).map(|quizzes| Task::Quizzes {
        commit_sha: task.commit_sha.clone(),
        fuizzes: quizzes.to_vec(),
    });
    let mut tasks: Vec<_> = pages.into_iter().map(Task::List).chain(changed).collect();
    if is_last {
        tasks.push(Task::Sweep { sync_id: task.sync_id });
    }
    Ok(tasks)
}

/// Writes down that a page is done, and those it led to. Whether none is left.
async fn finish_page(host: &impl Host, task: &ListTask, found: &[ListTask]) -> Result<bool, Broken> {
    #[derive(Deserialize)]
    struct Left {
        pages: u32,
    }

    let page = |page: &ListTask| {
        let sql = "INSERT OR IGNORE INTO full_sync_pages (sync_id, page) VALUES (?, ?)";
        Statement::new(sql, [page.sync_id.as_str().into(), page.name().into()])
    };
    let done = Statement::new(
        "UPDATE full_sync_pages SET done = 1 WHERE sync_id = ? AND page = ?",
        [task.sync_id.as_str().into(), task.name().into()],
    );
    let statements = [page(task)].into_iter().chain(found.iter().map(page));
    host.run(statements.chain([done]).collect()).await?;

    let left = "SELECT COUNT(*) AS pages FROM full_sync_pages WHERE sync_id = ? AND done = 0";
    let left: Vec<Left> = host.rows(Statement::new(left, [task.sync_id.as_str().into()])).await?;
    Ok(left.iter().all(|left| left.pages == 0))
}

/// Has every quiz that wasn't seen looked at, in the latest version there is.
async fn sweep(host: &impl Host, sync: String) -> Result<Vec<Task>, Error> {
    #[derive(Deserialize)]
    struct Unseen {
        id: String,
        path: Option<String>,
    }
    let sql = "SELECT id, path FROM fuizzes WHERE seen_in_sync IS NULL OR seen_in_sync <> ?";
    let unseen: Vec<Unseen> = host.rows(Statement::new(sql, [sync.as_str().into()])).await?;
    let sql = "DELETE FROM full_sync_pages WHERE sync_id = ? OR created_at < datetime('now', '-1 day')";
    host.run(vec![Statement::new(sql, [sync.into()])]).await?;
    let tasks = unseen.into_iter().map(|quiz| {
        Task::Quiz(QuizTask {
            path: quiz.path.unwrap_or(quiz.id),
            ..QuizTask::default()
        })
    });
    Ok(tasks.collect())
}
