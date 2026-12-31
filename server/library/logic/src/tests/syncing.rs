use std::time::Duration;

use serde_json::{Value, json};
use sha1::{Digest, Sha1};

use super::*;
use crate::{
    Error, Host, ListTask, QuizTask, Task, gitlab,
    sync::{PushedCommit, pushed},
};

const NO_TASKS: [Task; 0] = [];

const A: &str = "0b6f3c2e-1d4a-4f6b-9c1e-2a3b4c5d6e7f";
const B: &str = "f9ca26f6-32e9-59c9-b835-77478e8aee86";
const C: &str = "4926f2a3-5dce-51ad-aa85-5bc555cddf92";

fn config(title: &str) -> String {
    format!(
        "author = \"Someone\"\nlanguage = \"en\"\nsubjects = [\"Math\"]\n\n[config]\ntitle = \"{title}\"\nslides = []\n"
    )
}

#[allow(clippy::unnecessary_wraps, reason = "most of a task is optional")]
fn some(text: &str) -> Option<String> {
    Some(text.to_owned())
}

fn list(path: &str, page: u32) -> ListTask {
    ListTask {
        path: path.to_owned(),
        page,
        commit_sha: "head".to_owned(),
        commit_date: "2026-01-01T00:00:00.000Z".to_owned(),
        force: false,
        sync_id: "sync-1".to_owned(),
    }
}

fn sweep() -> Task {
    Task::Sweep {
        sync_id: "sync-1".to_owned(),
    }
}

fn quiz(path: &str, tree: Option<&str>) -> QuizTask {
    QuizTask {
        path: path.to_owned(),
        commit_sha: some("head"),
        commit_date: some("2026-01-01T00:00:00.000Z"),
        tree_sha: tree.map(str::to_owned),
        ..QuizTask::default()
    }
}

/// As a full sync finds it.
fn found(path: &str, tree: &str) -> QuizTask {
    QuizTask {
        sync_id: some("sync-1"),
        ..quiz(path, Some(tree))
    }
}

fn quizzes(quizzes: impl Into<Vec<QuizTask>>) -> Task {
    Task::Quizzes {
        commit_sha: "head".to_owned(),
        fuizzes: quizzes.into(),
    }
}

/// Does a task, and gives those that came of it.
async fn run(library: &Library<Memory>, task: Task) -> Vec<Task> {
    library.run(task).await.unwrap();
    library.host.queued()
}

fn write(gitlab: &FakeGitLab, path: &str, config: String) {
    let file = format!("{path}/config.toml");
    gitlab.repo().files.insert(file, config);
}

fn remove(gitlab: &FakeGitLab, path: &str) {
    gitlab.repo().files.remove(&format!("{path}/config.toml"));
}

fn tree<const N: usize>(items: [(&str, &str); N]) -> Vec<(String, String)> {
    items.map(|(path, hash)| (path.to_owned(), hash.to_owned())).to_vec()
}

/// Has a quiz in the library as it is on GitLab.
async fn synced(library: &Library<Memory>, gitlab: &FakeGitLab, path: &str, hash: &str) {
    write(gitlab, path, config(path));
    run(library, Task::Quiz(quiz(path, Some(hash)))).await;
    gitlab.repo().reads.clear();
}

fn is_there(library: &Library<Memory>, id: &str) -> bool {
    library.host.column(id, "id").is_some()
}

fn title(library: &Library<Memory>, id: &str) -> String {
    library.host.column(id, "title").unwrap()
}

fn at(id: &str) -> String {
    format!("community/{id}")
}

#[test]
fn tasks_in_the_queue_are_still_understood() {
    // As they were written before this was in Rust
    let one = json!({"kind": "fuiz", "path": "community/a", "commit_sha": "head", "commit_date": null,
        "tree_sha": null, "force": true, "same_id": ["b"]});
    let list = json!({"kind": "list", "path": "", "page": 1, "commit_sha": "head",
        "commit_date": "2026-01-01T00:00:00.000Z", "force": false, "sync_id": "sync-1"});
    let expected = QuizTask {
        path: "community/a".to_owned(),
        commit_sha: some("head"),
        force: true,
        same_id: vec!["b".to_owned()],
        ..QuizTask::default()
    };
    let read = |task: &Value| serde_json::from_value::<Task>(task.clone()).unwrap();
    assert_eq!(read(&one), Task::Quiz(expected.clone()));
    assert_eq!(
        read(&json!({"kind": "fuizzes", "commit_sha": "head", "fuizzes": [one]})),
        quizzes([expected])
    );
    assert_eq!(read(&list), Task::List(super::syncing::list("", 1)));
    assert_eq!(read(&json!({"kind": "sweep", "sync_id": "sync-1"})), sweep());
    assert_eq!(serde_json::to_value(read(&list)).unwrap(), list);
}

#[tokio::test]
async fn a_listing_leads_to_what_changed_and_no_more() {
    let (library, gitlab) = library().await;
    synced(&library, &gitlab, &at(A), "tree-a").await;
    let files = [("README.md", "x"), ("community", "g1"), (".gitlab", "g2")];
    gitlab.repo().trees.insert(String::new(), tree(files));
    let both = [(&*at(A), "tree-a"), (&*at(B), "tree-b")];
    gitlab.repo().trees.insert("community".to_owned(), tree(both));

    assert_eq!(
        run(&library, Task::List(list("", 1))).await,
        [Task::List(list("community", 1))]
    );
    // The last page also has those looked for that weren't found
    let next = run(&library, Task::List(list("community", 1))).await;
    assert_eq!(next, [quizzes([found(&at(B), "tree-b")]), sweep()]);

    let forced = ListTask {
        force: true,
        ..list("community", 1)
    };
    let next = run(&library, Task::List(forced)).await;
    let force = |quiz| QuizTask { force: true, ..quiz };
    assert_eq!(
        next[0],
        quizzes([force(found(&at(A), "tree-a")), force(found(&at(B), "tree-b"))])
    );
}

#[tokio::test]
async fn a_quiz_that_only_moved_is_not_read_again() {
    let (library, gitlab) = library().await;
    synced(&library, &gitlab, A, "tree-a").await;
    let moved = format!("generated/{A}");
    gitlab
        .repo()
        .trees
        .insert("generated".to_owned(), tree([(&*moved, "tree-a")]));
    assert_eq!(run(&library, Task::List(list("generated", 1))).await, [sweep()]);
    assert_eq!(library.host.column(A, "path"), Some(moved));
    assert_eq!(gitlab.repo().reads, [""; 0]);
}

#[tokio::test]
async fn a_long_directory_is_listed_a_page_at_a_time() {
    let (library, gitlab) = library().await;
    let ids = (0..101).map(|i| format!("community/{A}").replace("0b6f", &format!("{i:04}")));
    let all: Vec<_> = ids.map(|path| (path, "tree".to_owned())).collect();
    let last = found(&all[100].0, "tree");
    gitlab.repo().trees.insert("community".to_owned(), all);

    let first = run(&library, Task::List(list("community", 1))).await;
    assert_eq!(first[0], Task::List(list("community", 2)));
    // As many as GitLab gives at once
    assert_eq!(first.len(), 1 + 4);
    let second = run(&library, Task::List(list("community", 2))).await;
    assert_eq!(second, [quizzes([last]), sweep()]);
}

#[tokio::test]
async fn the_sweep_waits_for_every_page_however_often_one_is_repeated() {
    let (library, gitlab) = library().await;
    gitlab
        .repo()
        .trees
        .insert(String::new(), tree([("a", "g1"), ("b", "g2")]));
    for (path, is_last) in [("", false), ("a", false), ("a", false), ("", false), ("b", true)] {
        let next = run(&library, Task::List(list(path, 1))).await;
        assert_eq!(next.contains(&sweep()), is_last, "{path}");
    }
}

#[tokio::test]
async fn a_sweep_removes_only_what_is_really_gone() {
    let (library, gitlab) = library().await;
    for (id, hash) in [(A, "tree-a"), (B, "tree-b"), (C, "tree-c")] {
        synced(&library, &gitlab, &at(id), hash).await;
    }
    // B is gone. C is still there, though the listing missed it.
    remove(&gitlab, &at(B));
    gitlab
        .repo()
        .trees
        .insert("community".to_owned(), tree([(&*at(A), "tree-a")]));
    assert_eq!(run(&library, Task::List(list("community", 1))).await, [sweep()]);

    let checks = run(&library, sweep()).await;
    assert_eq!(checks.len(), 2);
    for check in checks {
        assert_eq!(run(&library, check).await, NO_TASKS);
    }
    assert_eq!([A, B, C].map(|id| is_there(&library, id)), [true, false, true]);
    assert!(!library.host.files.borrow().contains_key(B));
}

#[tokio::test]
async fn a_quiz_is_taken_over_as_it_is() {
    let (library, gitlab) = library().await;
    let path = at(A);
    synced(&library, &gitlab, &path, "tree-a").await;
    let columns = [
        ("title", &*path),
        ("path", &path),
        ("git_commit_sha", "head"),
        ("git_tree_sha", "tree-a"),
        ("published_at", "2026-01-01T00:00:00.000Z"),
        ("subjects", r#"["Math"]"#),
        ("keywords", "null"),
        ("generated", "0"),
    ];
    for (column, expected) in columns {
        assert_eq!(library.host.column(A, column).as_deref(), Some(expected), "{column}");
    }

    // It has the same hash, so there is nothing to read
    run(&library, Task::Quiz(quiz(&path, Some("tree-a")))).await;
    assert_eq!(gitlab.repo().reads, [""; 0]);

    // Nobody said which version, so it is the latest. It stays published when it first was
    let latest = QuizTask {
        path: path.clone(),
        ..QuizTask::default()
    };
    run(&library, Task::Quiz(latest.clone())).await;
    assert_eq!(library.host.column(A, "git_commit_sha").as_deref(), Some("newest"));
    assert_eq!(
        library.host.column(A, "updated_at").as_deref(),
        Some("2026-01-05T10:00:00.000Z")
    );
    assert_eq!(
        library.host.column(A, "published_at").as_deref(),
        Some("2026-01-01T00:00:00.000Z")
    );
    // Once it has that one, it is left alone
    write(&gitlab, &path, "not even TOML".to_owned());
    run(&library, Task::Quiz(latest)).await;
}

#[tokio::test]
async fn a_late_task_brings_no_older_version_back() {
    let (library, gitlab) = library().await;
    let path = at(A);
    synced(&library, &gitlab, &path, "old-tree").await;
    write(&gitlab, &path, config("Fixed"));
    let newer = QuizTask {
        commit_sha: some("fix"),
        commit_date: some("2026-01-02T00:00:00.000Z"),
        force: true,
        ..quiz(&path, None)
    };
    run(&library, Task::Quiz(newer)).await;
    let old = (("head".to_owned(), format!("{path}/config.toml")), config("Old"));
    gitlab.repo().at.extend([old]);

    run(&library, Task::Quiz(quiz(&path, Some("old-tree-2")))).await;
    assert_eq!(title(&library, A), "Fixed");
    // Neither does one that read it together with others
    run(&library, quizzes([quiz(&path, Some("old-tree-2"))])).await;
    assert_eq!(title(&library, A), "Fixed");
}

#[tokio::test]
async fn a_quiz_that_moved_in_a_push_stays_and_one_that_is_gone_does_not() {
    let (library, gitlab) = library().await;
    for id in [A, C] {
        synced(&library, &gitlab, &at(id), "tree").await;
        remove(&gitlab, &at(id));
    }
    let moved = QuizTask {
        force: true,
        same_id: vec![format!("generated/math/{A}")],
        ..quiz(&at(A), None)
    };
    run(&library, Task::Quiz(moved)).await;
    assert!(is_there(&library, A));
    run(&library, Task::Quiz(quiz(&at(C), None))).await;
    assert!(!is_there(&library, C));
}

#[tokio::test]
async fn several_quizzes_are_read_at_once() {
    let (library, gitlab) = library().await;
    let ids = [A, B, C];
    for id in ids {
        write(&gitlab, &at(id), config(id));
    }
    let all = ids.map(|id| quiz(&at(id), Some("tree")));
    assert_eq!(run(&library, quizzes(all.clone())).await, NO_TASKS);
    assert_eq!(gitlab.repo().batches, 1);
    assert_eq!(gitlab.repo().reads, [""; 0]);
    assert_eq!(ids.map(|id| title(&library, id)), ids);

    // One by one when that doesn't work, which also shows that one is gone
    gitlab.repo().no_batches = true;
    remove(&gitlab, &at(B));
    let forced = all.map(|quiz| QuizTask { force: true, ..quiz });
    assert_eq!(run(&library, quizzes(forced)).await, NO_TASKS);
    assert_eq!(gitlab.repo().reads.len(), 3);
    assert_eq!(ids.map(|id| is_there(&library, id)), [true, false, true]);
}

#[tokio::test]
async fn a_quiz_that_fails_is_tried_again_without_the_others() {
    let (library, gitlab) = library().await;
    write(&gitlab, &at(A), config("A"));
    write(&gitlab, &at(B), "not = = toml".to_owned());
    let broken = quiz(&at(B), Some("tree"));
    let next = run(&library, quizzes([quiz(&at(A), Some("tree")), broken.clone()])).await;
    assert_eq!(next, [Task::Quiz(broken)]);
    assert!(is_there(&library, A));

    let error = library.run(next[0].clone()).await.unwrap_err();
    assert_eq!(error.wait(), Duration::from_mins(10));
}

#[tokio::test]
async fn too_many_requests_are_waited_out() {
    let (library, gitlab) = library().await;
    write(&gitlab, &at(A), config("A"));
    gitlab.repo().too_many = true;
    for task in [
        quizzes([quiz(&at(A), None)]),
        Task::Quiz(quiz(&at(A), None)),
        Task::List(list("", 1)),
    ] {
        let error = library.run(task).await.unwrap_err();
        assert!(matches!(error, Error::GitLab(gitlab::Error::TooMany { seconds: 42 })));
        assert_eq!(error.wait(), Duration::from_secs(42));
    }
    assert_eq!(library.host.queued(), NO_TASKS);
}

/// A quiz with these pictures: one to show for it, and one of a question.
fn illustrated(cover: &str, picture: &str) -> String {
    let slide = format!(
        r#"[[config.slides]]
[config.slides.Info]
title = "Look"
media = {{ Image = {{ Url = {{ url = "{picture}", alt = "Shown" }} }} }}
"#
    );
    let start = config("Pictures").replace("slides = []\n", "");
    let start = start.replace("[config]", &format!("license = \" CC0 \"\n{cover}\n[config]"));
    format!("{start}{slide}")
}

#[tokio::test]
async fn pictures_come_along() {
    let (library, gitlab) = library().await;
    let path = at(A);
    let put = async |config: String| {
        write(&gitlab, &path, config);
        gitlab.repo().reads.clear();
        let task = QuizTask {
            force: true,
            ..quiz(&path, None)
        };
        run(&library, Task::Quiz(task)).await;
        let files = library.host.files(&format!("library/{A}/")).await.unwrap();
        let files: Vec<_> = files
            .iter()
            .map(|file| file.rsplit('/').next().unwrap().to_owned())
            .collect();
        (files, library.host.column(A, "thumbnail_file").unwrap())
    };
    let store = |file: &str, bytes: &str| {
        gitlab.repo().files.insert(format!("{path}/{file}"), bytes.to_owned());
    };
    store("a.webp", "small");
    store("b.webp", &format!("big{}", "x".repeat(300 << 10)));
    store("c.exe", "no picture");

    let (files, thumbnail) = put(illustrated("cover = { url = \"b.webp\", alt = \"A cover\" }", "a.webp")).await;
    assert_eq!(files, ["_thumbnail.png", "a.webp", "b.webp"]);
    assert_eq!(thumbnail, "_thumbnail.png");
    assert_eq!(library.host.column(A, "thumbnail_alt").as_deref(), Some("A cover"));
    assert_eq!(library.host.column(A, "license").as_deref(), Some("CC0"));
    let questions: Value = serde_json::from_slice(&library.host.files.borrow()[A]).unwrap();
    assert_eq!(questions["license"], "CC0");
    let url = questions.pointer("/config/slides/0/Info/media/Image/Url/url").unwrap();
    assert_eq!(url, &format!("/api/library/image/{A}/a.webp?v=head"));

    // The first picture of a question, without what isn't used anymore
    let expected = (vec!["a.webp".to_owned()], "a.webp".to_owned());
    assert_eq!(put(illustrated("", "a.webp")).await, expected);
    // It can also be without
    assert_eq!(put(illustrated("cover = false", "a.webp")).await.1, "null");
    // What isn't there, isn't a picture or is somewhere else is left out
    for file in ["gone.webp", "c.exe", "../a.webp"] {
        assert_eq!(put(illustrated("", file)).await, (vec![], "null".to_owned()), "{file}");
    }
}

#[tokio::test]
async fn a_picture_named_by_what_is_in_it_is_read_once() {
    let (library, gitlab) = library().await;
    let path = at(A);
    let hash = format!("{:x}", Bytes::copy_from_slice(&Sha1::digest("picture")));
    let reads_twice = async |name: &str| {
        let file = format!("{path}/{name}.webp");
        write(&gitlab, &path, illustrated("", &format!("{name}.webp")));
        gitlab.repo().files.insert(file.clone(), "picture".to_owned());
        let task = QuizTask {
            force: true,
            ..quiz(&path, None)
        };
        run(&library, Task::Quiz(task.clone())).await;
        gitlab.repo().reads.clear();
        run(&library, Task::Quiz(task)).await;
        gitlab.repo().reads.contains(&file)
    };
    assert!(!reads_twice(&hash).await);
    assert!(reads_twice(&"0".repeat(40)).await);
    assert!(reads_twice("photo").await);
}

fn commit(timestamp: &str, added: &[String], removed: &[String]) -> PushedCommit {
    let commit = json!({"timestamp": timestamp, "added": added, "modified": [], "removed": removed});
    serde_json::from_value(commit).unwrap()
}

#[test]
fn a_push_leads_to_what_it_touched() {
    let file = |directory: &str| format!("{directory}/config.toml");
    let moved = format!("generated/x/{B}");
    let commits = [
        commit("2026-01-01T00:00:00Z", &[file(&at(A)), file(&at(B))], &[]),
        commit("2026-01-02T00:00:00Z", &[file(&moved)], &[file(&at(B))]),
    ];
    let mut files: Vec<_> = commits.iter().flat_map(PushedCommit::paths).cloned().collect();
    files.push("README.md".to_owned());
    let task = |path: &str, day, same_id: &[String]| {
        Task::Quiz(QuizTask {
            commit_sha: some("after"),
            commit_date: some(day),
            force: true,
            same_id: same_id.to_vec(),
            ..quiz(path, None)
        })
    };
    let expected = [
        task(&at(A), "2026-01-01T00:00:00Z", &[]),
        task(&at(B), "2026-01-02T00:00:00Z", std::slice::from_ref(&moved)),
        task(&moved, "2026-01-02T00:00:00Z", &[at(B)]),
    ];
    assert_eq!(pushed(&files, "after", &commits), expected);
    assert_eq!(pushed(&["README.md".to_owned()], "after", &[]), NO_TASKS);

    // So many that it is quicker to look through everything
    let many: Vec<_> = (0..201)
        .map(|i| file(&at(A).replace("0b6f", &format!("{i:04}"))))
        .collect();
    let tasks = pushed(&many, "after", &[commit("2026-01-02T00:00:00Z", &many, &[])]);
    let [Task::List(list)] = &*tasks else {
        panic!("{tasks:?}")
    };
    assert_eq!(
        (&*list.path, &*list.commit_sha, &*list.commit_date),
        ("", "after", "2026-01-02T00:00:00Z")
    );
}

#[tokio::test]
async fn gitlab_tells_of_a_push() {
    let (library, gitlab) = library().await;
    let push = |branch: &str, total: usize| {
        let files = [format!("{}/config.toml", at(A))];
        json!({"object_kind": "push", "ref": branch, "before": "b", "after": "after",
            "total_commits_count": total,
            "commits": [{"id": "1", "timestamp": "2026-01-01T00:00:00Z", "added": files, "modified": [], "removed": []}]})
    };
    let tell = async |token: &str, event: Value| {
        let path = "/api/library/git-webhook";
        let answer = ask(&library, "POST", path, ("x-gitlab-token", token), event.to_string()).await;
        (answer.status().as_u16(), library.host.queued())
    };
    assert_eq!(tell("guess", push("refs/heads/main", 1)).await, (401, vec![]));
    assert_eq!(tell("hook", push("refs/heads/other", 1)).await, (204, vec![]));
    assert_eq!(tell("hook", json!({"object_kind": "issue"})).await, (204, vec![]));
    let (status, tasks) = tell("hook", push("refs/heads/main", 1)).await;
    assert_eq!((status, tasks.len()), (204, 1));

    // It doesn't tell of all commits, so it is asked what they changed
    gitlab.repo().changed = [A, B].map(|id| format!("{}/config.toml", at(id))).to_vec();
    assert_eq!(tell("hook", push("refs/heads/main", 30)).await.1.len(), 2);
    gitlab.repo().changed = vec!["README.md".to_owned(); 1000];
    let (_, tasks) = tell("hook", push("refs/heads/main", 30)).await;
    assert!(matches!(&*tasks, [Task::List(list)] if list.commit_sha == "head"));

    gitlab.repo().too_many = true;
    assert_eq!(tell("hook", push("refs/heads/main", 30)).await, (204, vec![]));
}

#[tokio::test]
async fn whoever_runs_this_can_ask_for_a_sync() {
    let (library, _gitlab) = library().await;
    let sync = async |path: &str, authorization: &str| {
        let header = ("authorization", authorization);
        let answer = ask(&library, "POST", &format!("/api/library/manual-sync{path}"), header, "").await;
        (answer.status().as_u16(), library.host.queued())
    };
    assert_eq!(sync("", "Bearer guess").await, (401, vec![]));
    assert_eq!(sync("", "hook").await, (401, vec![]));
    for (path, forced) in [("", false), ("?force=true", true)] {
        let (status, tasks) = sync(path, "Bearer hook").await;
        assert_eq!(status, 202);
        let [Task::List(list)] = &*tasks else {
            panic!("{tasks:?}")
        };
        assert_eq!((&*list.commit_date, list.force), ("2026-01-05T10:00:00.000Z", forced));
    }
}
