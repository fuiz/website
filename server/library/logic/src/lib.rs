//! The library: quizzes people published, looked up in a copy of their Git repository that is
//! kept in a database. Also what goes with it: publishing one, links to one that isn't published,
//! and the search for free pictures to make one with.
//!
//! This is what the library does wherever it runs. The server around it passes on every request to
//! one of its [`PLACES`], and sends back the answer. What it has to be able to do is in [`Host`].

mod browse;
mod content;
mod gitlab;
mod host;
mod images;
mod import;
mod paths;
mod pictures;
mod publish;
mod published;
mod push;
mod query;
mod quiz;
mod quiz_sync;
mod ready_made;
mod search;
mod shares;
mod sync;
mod time;

use std::time::Duration;

use fuiz_protocol::library::{Account, Offers};
use http::{HeaderValue, Method, StatusCode, header};
use serde_json::json as object;
use server_common::{
    Answer, Params, Request, empty, json,
    login::{Credentials, Provider, SameSite},
    refusal, text,
};
use subtle::ConstantTimeEq;

use gitlab::GitLab;
use pictures::Pictures;

pub use host::{Broken, Host, Statement, Value};
pub use import::{Import, import, is_quiz};
pub use sync::{Error, ListTask, QuizTask, Task};

/// The tables, for a library that is new.
pub const SCHEMA: &str = include_str!("../schema.sql");

/// Where this is on the site, with all that is below each.
pub const PLACES: [&str; 4] = ["/api/library", "/api/pictures", "/api/git", "/api/share"];

/// How long a task waits when GitLab wants no more requests. Past that, it is tried again later.
const LONGEST_WAIT: Duration = Duration::from_secs(5);

/// What the library is a copy of.
#[derive(Debug, Clone)]
struct Repository {
    /// Where GitLab is
    site: String,
    /// Its owner and its name
    project: String,
    /// The one that people see
    branch: String,
}

/// The library there is on a server.
#[derive(Debug, Clone)]
pub struct Library<H> {
    host: H,
    http: reqwest::Client,
    repository: Repository,
    /// Where people log in to publish
    accounts: Provider,
    /// Lets this read the repository more often than just anyone may
    bot_token: String,
    /// Shows that it is GitLab, or whoever runs this, who asks for a sync
    sync_secret: String,
    pictures: Option<Pictures>,
}

fn not_found() -> Answer {
    refusal(StatusCode::NOT_FOUND, "Not found")
}

/// An answer that says why there is none, for the site's own pages.
fn problem(status: StatusCode, name: &(impl ToString + ?Sized)) -> Answer {
    let mut answer = json(&object!({ "error": name.to_string() }));
    *answer.status_mut() = status;
    answer
}

fn logged_out() -> Answer {
    problem(StatusCode::UNAUTHORIZED, "git_auth_required")
}

fn with(mut answer: Answer, name: header::HeaderName, value: &'static str) -> Answer {
    answer.headers_mut().insert(name, HeaderValue::from_static(value));
    answer
}

/// Where someone goes who chose not to log in: back to their quiz. The page to publish it would
/// only ask them again.
fn after_declining(page: String) -> String {
    let (path, query) = page.split_once('?').unwrap_or((&page, ""));
    let Some(site) = path.trim_end_matches('/').strip_suffix("/publish") else {
        return page;
    };
    match Params::new(query).get("id") {
        Some(id) if !id.is_empty() && id.bytes().all(|byte| byte.is_ascii_digit()) => {
            format!("{site}/quiz/{id}/edit")
        }
        _ => format!("{site}/create"),
    }
}

impl<H: Host> Library<H> {
    /// With the settings that `var` finds, which are empty when there are none.
    pub fn new(host: H, var: impl Fn(&str) -> String) -> Self {
        let or = |name, usual: &str| match var(name) {
            set if set.is_empty() => usual.to_owned(),
            set => set,
        };
        let site = "https://gitlab.com".to_owned();
        let http = reqwest::Client::new();
        Self {
            host,
            http: http.clone(),
            accounts: Provider {
                credentials: Credentials {
                    id: var("GITLAB_CLIENT_ID"),
                    secret: var("GITLAB_CLIENT_SECRET"),
                    redirect_uri: var("GITLAB_REDIRECT_URI"),
                },
                authorize: format!("{site}/oauth/authorize"),
                tokens: format!("{site}/oauth/token"),
                // Nothing less lets it make a copy of the library in their name, and a merge request
                ask_for: &[("scope", "api")],
                cookies: &["git_tokens_gitlab"],
                same_site: SameSite::Lax,
                state_cookie: "git_oauth_state",
                page_cookie: "git_oauth_return",
                http,
            },
            repository: Repository {
                site,
                project: format!("{}/{}", or("GIT_REPO_OWNER", "fuiz"), or("GIT_REPO_NAME", "library")),
                branch: or("GIT_DEFAULT_BRANCH", "main"),
            },
            bot_token: var("GIT_BOT_TOKEN"),
            sync_secret: var("GIT_WEBHOOK_SECRET"),
            pictures: Pictures::new(var("OPENVERSE_CLIENT_ID"), var("OPENVERSE_CLIENT_SECRET")),
        }
    }

    /// Answers a request to somewhere in one of the [`PLACES`].
    pub async fn answer(&self, request: &Request) -> Answer {
        self.route(request).await.unwrap_or_else(|error| {
            log::error!("{} {}: {error}", request.method(), request.uri().path());
            refusal(StatusCode::INTERNAL_SERVER_ERROR, "The library has a problem")
        })
    }

    async fn route(&self, request: &Request) -> Result<Answer, Broken> {
        let host = &self.host;
        let asked = request.uri().query().unwrap_or_default();
        let path = request.uri().path();
        let path = path.strip_prefix("/api/").unwrap_or(path).trim_end_matches('/');
        let path: Vec<_> = path.split('/').collect();
        let is_get = matches!(*request.method(), Method::GET | Method::HEAD);
        if !is_get && request.method() != Method::POST {
            return Ok(empty(StatusCode::METHOD_NOT_ALLOWED));
        }
        Ok(match (is_get, &*path) {
            (true, ["library", "offers"]) => json(&Offers {
                library: quiz::exists(host).await?,
                pictures: self.pictures.is_some(),
                publishing: self.accounts.credentials.are_complete(),
            }),
            (true, ["library", "browse"]) => json(&browse::browse(host, asked).await?),
            (true, ["library", "more"]) => json(&browse::more(host, asked).await?),
            (true, ["library", "ready-made"]) => json(&ready_made::ready_made(host, asked).await?),
            (true, ["library", "quiz", id]) => quiz::quiz(host, id).await?.map_or_else(not_found, |quiz| json(&quiz)),
            (true, ["library", "quiz", id, "questions"]) => self.questions(id).await?,
            (true, ["library", "image", id, file]) => self.image(id, file, asked).await?,
            (true, ["library", "thumbnail", id]) => self.thumbnail(id).await?,

            (false, ["library", "publish-check"]) => self.publish_check(request).await,
            (false, ["library", "publish"]) => self.publish(request),
            (false, ["library", "git-webhook"]) => self.pushed(request).await,
            (false, ["library", "manual-sync"]) => self.sync(request).await,

            (true, ["git", "login"]) if self.accounts.credentials.are_complete() => self.accounts.start(request),
            (true, ["git", "callback"]) => self.logged_in(request).await,
            (true, ["git", "account"]) => self.account(request).await,

            (false, ["share"]) if request.body().len() > shares::LARGEST => empty(StatusCode::PAYLOAD_TOO_LARGE),
            (false, ["share"]) => match shares::share(host, request.body()).await? {
                Some(id) => json(&id),
                None => refusal(StatusCode::BAD_REQUEST, "Not a quiz"),
            },
            (true, ["share", id]) => match shares::shared(host, id).await? {
                Some(quiz) => text("application/json", quiz),
                None => not_found(),
            },

            (true, ["pictures"]) => self.search_pictures(request, asked).await,
            (false, ["pictures", "token"]) => self.bring_token(request).await,
            _ => not_found(),
        })
    }

    async fn questions(&self, id: &str) -> Result<Answer, Broken> {
        if !images::is_id(id) {
            return Ok(not_found());
        }
        let questions = self.host.file(id).await?;
        Ok(questions.map_or_else(not_found, |questions| text("application/json", questions)))
    }

    async fn image(&self, id: &str, file: &str, asked: &str) -> Result<Answer, Broken> {
        let Some(key) = images::key(id, file) else {
            return Ok(not_found());
        };
        let Some(picture) = self.host.file(&key).await? else {
            return Ok(not_found());
        };
        let answer = text(images::content_type(file), picture);
        let answer = with(answer, header::CACHE_CONTROL, images::cache_control(asked));
        Ok(with(answer, header::X_CONTENT_TYPE_OPTIONS, "nosniff"))
    }

    /// Sends links from before pictures were stored apart to where they are.
    async fn thumbnail(&self, id: &str) -> Result<Answer, Broken> {
        let quiz = quiz::quiz(&self.host, id).await?;
        let thumbnail = quiz.and_then(|quiz| HeaderValue::from_str(&quiz.thumbnail?).ok());
        let Some(thumbnail) = thumbnail else {
            return Ok(not_found());
        };
        let mut answer = empty(StatusCode::MOVED_PERMANENTLY);
        answer.headers_mut().insert(header::LOCATION, thumbnail);
        Ok(answer)
    }

    /// The repository, as the library itself reads it.
    fn gitlab(&self) -> GitLab<'_, H> {
        self.gitlab_as(&self.bot_token)
    }

    fn gitlab_as<'a>(&'a self, token: &'a str) -> GitLab<'a, H> {
        GitLab {
            host: &self.host,
            http: &self.http,
            repository: &self.repository,
            token,
            longest_wait: LONGEST_WAIT,
        }
    }

    /// What lets this into the account of whoever sent a request, if they are logged in.
    fn token(&self, request: &Request) -> Option<String> {
        Some(self.accounts.login(request.headers())?.access_token)
    }

    async fn logged_in(&self, request: &Request) -> Answer {
        let back = self.accounts.finish(request, after_declining).await;
        back.unwrap_or_else(|error| {
            log::warn!("Someone couldn't log in to GitLab: {error}");
            refusal(error.status(), &error)
        })
    }

    /// Who is logged in. A login ends after a while, which GitLab says when it is asked.
    async fn account(&self, request: &Request) -> Answer {
        let Some(token) = self.token(request) else {
            return logged_out();
        };
        let answer = match self.gitlab_as(&token).name().await {
            Ok(name) => json(&Account { name }),
            Err(error) => {
                log::info!("Whoever was logged in to GitLab isn't anymore: {error}");
                logged_out()
            }
        };
        with(answer, header::CACHE_CONTROL, "private, no-store")
    }

    async fn publish_check(&self, request: &Request) -> Answer {
        let Some(token) = self.token(request) else {
            return logged_out();
        };
        match serde_json::from_slice(request.body()) {
            Ok(quiz) => json(&published::check(&self.gitlab_as(&token), &quiz).await),
            Err(_) => problem(StatusCode::BAD_REQUEST, "invalid_fuiz"),
        }
    }

    fn publish(&self, request: &Request) -> Answer {
        let Some(token) = self.token(request) else {
            return logged_out();
        };
        match publish::Quiz::read(request.body()) {
            Ok(quiz) => {
                let (http, repository) = (self.http.clone(), self.repository.clone());
                publish::publish(&self.host, http, repository, token, quiz)
            }
            Err(error) => problem(error.status(), &error),
        }
    }

    /// Whether a request came with the secret for a sync.
    fn may_sync(&self, sent: Option<&HeaderValue>, before: &str) -> bool {
        let secret = sent.and_then(|sent| sent.as_bytes().strip_prefix(before.as_bytes()));
        !self.sync_secret.is_empty() && secret.is_some_and(|sent| sent.ct_eq(self.sync_secret.as_bytes()).into())
    }

    /// GitLab says that something was pushed. It turns itself off after it was refused a few times,
    /// so it isn't told when something goes wrong here. The next full sync makes up for that.
    async fn pushed(&self, request: &Request) -> Answer {
        if !self.may_sync(request.headers().get("x-gitlab-token"), "") {
            return empty(StatusCode::UNAUTHORIZED);
        }
        // Other events have other things in them, and don't matter
        let Ok(push) = serde_json::from_slice(request.body()) else {
            return empty(StatusCode::NO_CONTENT);
        };
        let queued = async {
            let tasks = push::tasks(&self.gitlab(), &push).await?;
            Ok::<_, Error>(self.host.later(tasks).await?)
        };
        if let Err(error) = queued.await {
            log::error!("A push wasn't taken over: {error}");
        }
        empty(StatusCode::NO_CONTENT)
    }

    /// Someone who runs this asks for a full sync, also of what didn't change with `?force=true`.
    async fn sync(&self, request: &Request) -> Answer {
        if !self.may_sync(request.headers().get(header::AUTHORIZATION), "Bearer ") {
            return empty(StatusCode::UNAUTHORIZED);
        }
        let asked = Params::new(request.uri().query().unwrap_or_default());
        match self.sync_everything(asked.get("force") == Some("true")).await {
            Ok(()) => empty(StatusCode::ACCEPTED),
            Err(error) => {
                log::error!("The full sync didn't start: {error}");
                refusal(StatusCode::BAD_GATEWAY, &error)
            }
        }
    }

    /// Starts to go through all of the repository, and takes over what is different: normally only
    /// quizzes that changed, and with `force` every one.
    ///
    /// # Errors
    ///
    /// When GitLab can't be reached, or the server around this keeps no tasks.
    pub async fn sync_everything(&self, force: bool) -> Result<(), Error> {
        let task = sync::everything(&self.gitlab(), force).await?;
        Ok(self.host.later(vec![task]).await?)
    }

    /// Does one of the tasks that waited, and queues those that come of it.
    ///
    /// # Errors
    ///
    /// When it should be tried again, after [a while](Error::wait).
    pub async fn run(&self, task: Task) -> Result<(), Error> {
        let next = sync::run(&self.gitlab(), task).await?;
        Ok(self.host.later(next).await?)
    }

    async fn search_pictures(&self, request: &Request, asked: &str) -> Answer {
        // The searches there are in a day are for this site
        let from = request.headers().get("sec-fetch-site");
        let is_ours = from.is_none_or(|from| from != "cross-site");
        let Some(pictures) = self.pictures.as_ref().filter(|_| is_ours) else {
            return not_found();
        };
        match pictures.search(&self.host, asked).await {
            Ok(found) => with(json(&found), header::CACHE_CONTROL, pictures::CACHE_CONTROL),
            Err(error) => no_pictures(&error),
        }
    }

    async fn bring_token(&self, request: &Request) -> Answer {
        let Some(pictures) = &self.pictures else {
            return not_found();
        };
        let authorization = request.headers().get(header::AUTHORIZATION);
        let authorization = authorization.and_then(|value| value.to_str().ok()).unwrap_or_default();
        match pictures.bring(&self.host, authorization, request.body()).await {
            Ok(()) => empty(StatusCode::NO_CONTENT),
            Err(error) => no_pictures(&error),
        }
    }
}

fn no_pictures(error: &pictures::Error) -> Answer {
    if let pictures::Error::Unreachable(error) = error {
        log::error!("Failed to search for pictures: {error}");
    }
    refusal(error.status(), "No pictures")
}

#[cfg(test)]
mod testing;
#[cfg(test)]
mod tests;
