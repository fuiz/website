//! The library as a whole, with a GitLab of its own.

mod fake_gitlab;
mod publishing;
mod routes;
mod syncing;

use bytes::Bytes;
use fake_gitlab::FakeGitLab;
use serde_json::Value;

use crate::{Library, testing::Memory};
use server_common::{Answer, Request};

/// A library that is new, and the GitLab it is a copy of.
async fn library() -> (Library<Memory>, FakeGitLab) {
    let gitlab = FakeGitLab::start().await;
    let settings = |name: &str| {
        let set = match name {
            "GITLAB_CLIENT_ID" => "fuiz",
            "GITLAB_CLIENT_SECRET" => "secret",
            "GITLAB_REDIRECT_URI" => "https://fuiz.org/api/git/callback",
            "GIT_BOT_TOKEN" => "bot",
            "GIT_WEBHOOK_SECRET" => "hook",
            _ => "",
        };
        set.to_owned()
    };
    let mut library = Library::new(Memory::new(), settings);
    library.repository.site = gitlab.site();
    library.accounts.tokens = format!("{}/oauth/token", gitlab.site());
    (library, gitlab)
}

/// What someone who is logged in sends along.
const LOGGED_IN: (&str, &str) = ("cookie", r#"git_tokens_gitlab={"access_token":"someone"}"#);

async fn ask(
    library: &Library<Memory>,
    method: &str,
    path: &str,
    header: (&str, &str),
    body: impl Into<Bytes>,
) -> Answer {
    let request = Request::new(body.into());
    let (mut about, body) = request.into_parts();
    about.method = method.parse().unwrap();
    about.uri = path.parse().unwrap();
    if !header.0.is_empty() {
        let name: http::HeaderName = header.0.parse().unwrap();
        about.headers.insert(name, header.1.parse().unwrap());
    }
    library.answer(&Request::from_parts(about, body)).await
}

async fn get(library: &Library<Memory>, path: &str) -> Answer {
    ask(library, "GET", path, ("", ""), "").await
}

async fn body(answer: Answer) -> String {
    String::from_utf8(answer.into_body().whole().await.unwrap().to_vec()).unwrap()
}

async fn json(answer: Answer) -> Value {
    serde_json::from_str(&body(answer).await).unwrap()
}
