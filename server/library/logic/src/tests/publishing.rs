use serde_json::json;

use super::*;
use crate::{QuizTask, Task};

const QUIZ: &str = r#"author = "Someone"
language = "en"
subjects = [ "Math", "Art" ]
cover = { url = "b.png", alt = "" }

[config]
title = "Two \"twos\""

[[config.slides]]
[config.slides.MultipleChoice]
title = "2 + 2?"
answers = [ { content = { Text = "4" }, correct = true }, { content = { Text = "5" }, correct = false } ]
"#;

fn sent(config: &str) -> String {
    json!({"config": config, "files": {"a.webp": "YQ==", "b.png": "Yg=="}}).to_string()
}

/// Publishes it, and gives what was said about it.
async fn publish(library: &Library<Memory>, sent: String) -> (u16, String) {
    let answer = ask(library, "POST", "/api/library/publish", LOGGED_IN, sent).await;
    let status = answer.status().as_u16();
    library.host.finish().await;
    (status, body(answer).await)
}

const DONE: &str = "\"keywords\"\n\"fork\"\n\"branch\"\n\"files\"\n\"merge-request\"\n";

#[tokio::test]
async fn a_quiz_is_sent_to_be_taken_into_the_library() {
    let (library, gitlab) = library().await;
    *library.host.thought.borrow_mut() = Some(r#"{"keywords": ["sum", "a \"b\""]}"#.to_owned());
    let (status, said) = publish(&library, sent(QUIZ)).await;
    assert_eq!(status, 200);
    let done = "{\"done\":\"https://gitlab.com/fuiz/library/-/merge_requests/7\"}\n";
    assert_eq!(said, format!("{DONE}{done}"));

    let id = {
        let repo = gitlab.repo();
        let branch = repo.branches[0].clone();
        let id = branch.strip_prefix("submission/").unwrap().to_owned();
        let commit = &repo.commits[0];
        assert_eq!(commit["branch"], branch);
        assert_eq!(commit["commit_message"], "Add fuiz: Two \"twos\" (3 files)");
        let at = |i: usize, name: &str| commit["actions"][i][name].as_str().unwrap().to_owned();
        assert_eq!(at(0, "file_path"), format!("community/{id}/config.toml"));
        assert_eq!(
            at(0, "content"),
            format!("license = \"CC BY 4.0\"\nkeywords = [\"sum\",\"a \\\"b\\\"\"]\n{QUIZ}")
        );
        assert_eq!(at(1, "file_path"), format!("community/{id}/a.webp"));
        assert_eq!((at(1, "encoding"), at(1, "content")), ("base64".into(), "YQ==".into()));

        let request = &repo.requests[0];
        assert_eq!(request["title"], "[Submission] Two \"twos\"");
        assert_eq!(request["target_project_id"], 1);
        let description = request["description"].as_str().unwrap();
        for line in [
            "**Subjects:** Math, Art",
            "**Grades:** None",
            "- **Slides:** 1",
            "- **Images:** 2 file(s)",
            "- **Cover:** b.png",
        ] {
            assert!(
                description.lines().any(|written| written == line),
                "{line} in {description}"
            );
        }
        id
    };

    // Trying again, with other keywords, goes on with the same one
    *library.host.thought.borrow_mut() = Some("I'd say: numbers".to_owned());
    let again = format!("{{\"done\":\"{}/fuiz/library/-/merge_requests/7\"}}\n", gitlab.site());
    assert_eq!(publish(&library, sent(QUIZ)).await.1, format!("{DONE}{again}"));
    assert_eq!(gitlab.repo().requests.len(), 1);

    // What is in the commit is a quiz that can be taken over
    let files: Vec<_> = {
        let repo = gitlab.repo();
        let actions = repo.commits[0]["actions"].as_array().unwrap().iter();
        let text = |value: &Value| value.as_str().unwrap().to_owned();
        actions
            .map(|action| (text(&action["file_path"]), text(&action["content"])))
            .collect()
    };
    gitlab.repo().files.extend(files);
    let task = QuizTask {
        path: format!("community/{id}"),
        ..QuizTask::default()
    };
    library.run(Task::Quiz(task)).await.unwrap();
    assert_eq!(
        library.host.column(&id, "keywords").as_deref(),
        Some(r#"["sum","a \"b\""]"#)
    );
    assert_eq!(library.host.column(&id, "thumbnail_file").as_deref(), Some("b.png"));
}

#[tokio::test]
async fn someone_is_told_when_it_does_not_work() {
    let (library, gitlab) = library().await;
    gitlab.repo().too_many = true;
    assert_eq!(
        publish(&library, sent(QUIZ)).await,
        (200, "\"keywords\"\n\"fork\"\n\"failed\"\n".to_owned())
    );
}

#[tokio::test]
async fn only_whole_quizzes_of_someone_are_published() {
    let (library, gitlab) = library().await;
    let logged_out = ask(&library, "POST", "/api/library/publish", ("", ""), sent(QUIZ)).await;
    assert_eq!(logged_out.status(), 401);
    assert_eq!(json(logged_out).await, json!({"error": "git_auth_required"}));

    let no_quiz = (400, r#"{"error":"invalid_fuiz"}"#.to_owned());
    for config in [
        "",
        "not = = toml",
        &QUIZ.replace("Someone", " "),
        &QUIZ.replace("[config]", "license = \"mine\"\n[config]"),
        &QUIZ.replace("[[config.slides]]", "[[config.others]]"),
    ] {
        assert_eq!(publish(&library, sent(config)).await, no_quiz, "{config}");
    }
    let elsewhere = sent(QUIZ).replace("a.webp", "../a.webp");
    assert_eq!(publish(&library, elsewhere).await, no_quiz);
    let no_cover = sent(&QUIZ.replace("b.png", "c.png"));
    assert_eq!(
        publish(&library, no_cover).await,
        (400, r#"{"error":"invalid_cover"}"#.to_owned())
    );
    let big = sent(QUIZ).replace("YQ==", &"A".repeat(25 << 20));
    assert_eq!(publish(&library, big).await, (413, r#"{"error":"too_big"}"#.to_owned()));
    assert_eq!(gitlab.repo().branches, [""; 0]);
}

#[tokio::test]
async fn one_that_is_there_already_is_found() {
    let (library, gitlab) = library().await;
    let id = "0b6f3c2e-1d4a-4f6b-9c1e-2a3b4c5d6e7f";
    gitlab
        .repo()
        .files
        .insert(format!("community/{id}/config.toml"), QUIZ.to_owned());
    let task = QuizTask {
        path: format!("community/{id}"),
        ..QuizTask::default()
    };
    library.run(Task::Quiz(task)).await.unwrap();

    let slide = |title: &str| {
        let answers =
            json!([{"content": {"Text": "5"}, "correct": true}, {"content": {"Text": "4"}, "correct": false}]);
        json!({"MultipleChoice": {"title": title, "answers": answers}})
    };
    let check = async |title: &str, slides: Value, source: Option<&str>| {
        let quiz = json!({"title": title, "slides": slides, "source": source}).to_string();
        let answer = ask(&library, "POST", "/api/library/publish-check", LOGGED_IN, quiz).await;
        assert_eq!(answer.status(), 200);
        json(answer).await
    };
    let found = check("two TWOS", json!([slide("2 + 2?")]), None).await;
    assert_eq!(found["in_library"]["quiz"]["id"], id);
    assert_eq!(found["in_library"]["all"], true);
    assert_eq!(found["waiting"], Value::Null);
    // Renamed, but it is known where it came from
    let half = json!([slide("2 + 2?"), slide("3 + 3?")]);
    assert_eq!(check("Sums", half.clone(), None).await["in_library"], Value::Null);
    assert_eq!(check("Sums", half, Some(id)).await["in_library"]["all"], false);
    // The same title with other questions, or with none
    let others = json!([slide("2 + 2?"), slide("3 + 3?"), slide("4 + 4?")]);
    assert_eq!(check("Two twos", others, None).await["in_library"], Value::Null);
    assert_eq!(check("Two twos", json!([]), None).await["in_library"], Value::Null);

    publish(&library, sent(QUIZ)).await;
    let waiting = check(" Two  \"twos\"", json!([]), None).await;
    assert_eq!(waiting["waiting"], "https://gitlab.com/fuiz/library/-/merge_requests/7");
    assert_eq!(check("Two", json!([]), None).await["waiting"], Value::Null);

    // Neither being found is no reason not to publish
    gitlab.repo().too_many = true;
    assert_eq!(
        check("Two", json!([]), None).await,
        json!({"in_library": null, "waiting": null})
    );
}

#[tokio::test]
async fn someone_logs_in_to_publish() {
    let (library, _gitlab) = library().await;
    let account = async |header| {
        let answer = ask(&library, "GET", "/api/git/account", header, "").await;
        (answer.status().as_u16(), body(answer).await)
    };
    let logged_out = (401, r#"{"error":"git_auth_required"}"#.to_owned());
    assert_eq!(account(("", "")).await, logged_out);
    assert_eq!(
        account(("cookie", r#"git_tokens_gitlab={"access_token":"old"}"#)).await,
        logged_out
    );
    // As it was written before this was in Rust
    let before = "git_tokens_gitlab=%7B%22access_token%22%3A%22someone%22%2C%22token_type%22%3A%22Bearer%22%7D";
    assert_eq!(
        account(("cookie", before)).await,
        (200, r#"{"name":"someone"}"#.to_owned())
    );

    let start = get(&library, "/api/git/login?return=%2Fen%2Fpublish%3Fid%3D7").await;
    assert_eq!(start.status(), 302);
    let to = start.headers()["location"].to_str().unwrap();
    assert!(to.starts_with("https://gitlab.com/oauth/authorize?client_id=fuiz&") && to.contains("scope=api"));
    let state = to.rsplit_once("state=").unwrap().1;
    let cookies = format!("git_oauth_state={state}; git_oauth_return=%2Fen%2Fpublish%3Fid%3D7");
    let back = async |query: &str| {
        let path = format!("/api/git/callback?{query}");
        ask(&library, "GET", &path, ("cookie", &cookies), "").await
    };
    let done = back(&format!("code=1&state={state}")).await;
    assert_eq!(done.headers()["location"], "/en/publish?id=7");
    let kept = done.headers().get_all("set-cookie").iter().next_back().unwrap();
    // The page they come back to asks who they are
    assert!(kept.to_str().unwrap().contains("SameSite=Lax"));
    assert_eq!(
        back("error=access_denied").await.headers()["location"],
        "/en/quiz/7/edit"
    );
    assert_eq!(back("code=1&state=guess").await.status(), 403);
}

#[test]
fn whoever_does_not_log_in_goes_back_to_their_quiz() {
    let after = |page: &str| crate::after_declining(page.to_owned());
    assert_eq!(after("/publish?id=12"), "/quiz/12/edit");
    assert_eq!(after("/de/publish/?a=1&id=3"), "/de/quiz/3/edit");
    assert_eq!(after("/de/publish?id=x"), "/de/create");
    assert_eq!(after("/publish"), "/create");
    assert_eq!(after("/library"), "/library");
}
