//! Keeps a copy of someone's quizzes and reports in their own Google Drive, in a folder there that
//! only this site can see. Nothing of it stays on the server: what lets it into the Drive is in a
//! cookie that comes with each request.
//!
//! This is what the backup does wherever it runs. The server around it passes on every request to
//! `/api/gdrive`, and sends back the answer.

mod drive;
mod files;

use drive::Google;
use files::{Kind, Upload};
use http::{HeaderValue, Method, StatusCode, header};
use percent_encoding::percent_decode_str;
use serde_json::json;
use server_common::{
    Answer, Params, Request, json,
    login::{self, Credentials, Login},
    refusal,
};
use thiserror::Error;

/// Where this is on the site.
pub const PLACE: &str = "/api/gdrive";

/// Why something couldn't be done.
#[derive(Debug, Error)]
enum Error {
    #[error("{0}")]
    BadRequest(&'static str),
    /// Logging in again helps, and nothing else does
    #[error("not logged in to Google")]
    LoggedOut,
    #[error("{0}")]
    Login(#[from] login::Error),
    #[error("not found")]
    NotFound,
    #[error("already there")]
    AlreadyThere,
    /// Somebody else was first
    #[error("changed in the meantime")]
    Changed,
    #[error("kept changing while it was read")]
    KeptChanging,
    #[error("Google can't be reached: {0}")]
    Unreachable(reqwest::Error),
}

impl From<reqwest::Error> for Error {
    fn from(error: reqwest::Error) -> Self {
        // The address says which quiz it is about, which is nobody's business
        Self::Unreachable(error.without_url())
    }
}

impl Error {
    fn status(&self) -> StatusCode {
        match self {
            Self::BadRequest(_) => StatusCode::BAD_REQUEST,
            Self::LoggedOut => StatusCode::UNAUTHORIZED,
            Self::Login(error) => error.status(),
            Self::NotFound => StatusCode::NOT_FOUND,
            Self::AlreadyThere => StatusCode::CONFLICT,
            Self::Changed => StatusCode::PRECONDITION_FAILED,
            Self::KeptChanging => StatusCode::SERVICE_UNAVAILABLE,
            Self::Unreachable(_) => StatusCode::BAD_GATEWAY,
        }
    }
}

fn refuse(error: &Error, request: &Request) -> Answer {
    if let Error::Unreachable(_) | Error::Login(login::Error::Unreachable(_)) = error {
        log::error!("{} {PLACE}: {error}", request.method());
    }
    refusal(error.status(), error)
}

/// Backs up to Google Drive, in the name of a site that Google knows.
#[derive(Debug, Clone)]
pub struct Backup {
    google: Option<Google>,
}

impl Backup {
    /// With what Google knows this site by. Without all of that there is no backup.
    pub fn new(credentials: Credentials) -> Self {
        Self {
            google: credentials.are_complete().then(|| Google::new(credentials)),
        }
    }

    /// Answers a request to somewhere in [`PLACE`].
    pub async fn answer(&self, request: &Request) -> Answer {
        let answer = match &self.google {
            Some(google) => route(google, request).await,
            None if within(request) == "status" => Ok(status(false, false)),
            None => Err(Error::NotFound),
        };
        let mut answer = answer.unwrap_or_else(|error| refuse(&error, request));
        // It is one person's, and may change on their other devices
        let headers = answer.headers_mut();
        headers.insert(header::CACHE_CONTROL, HeaderValue::from_static("private, no-store"));
        headers.insert(header::X_CONTENT_TYPE_OPTIONS, HeaderValue::from_static("nosniff"));
        answer
    }
}

/// The part of the address after [`PLACE`].
fn within(request: &Request) -> &str {
    let path = request.uri().path();
    path.strip_prefix(PLACE).unwrap_or(path).trim_matches('/')
}

/// Whether there is a backup here, and whether they are logged in to it.
fn status(available: bool, authenticated: bool) -> Answer {
    json(&json!({ "authenticated": authenticated, "available": available }))
}

async fn route(google: &Google, request: &Request) -> Result<Answer, Error> {
    let accounts = &google.accounts;
    let login = accounts.login(request.headers());
    match (request.method(), within(request)) {
        (&Method::GET, "status") => return Ok(status(true, login.is_some())),
        (&Method::GET, "login") => return Ok(accounts.start(request)),
        // They go on with what they were doing, logged in or not
        (&Method::GET, "callback") => return Ok(accounts.finish(request, |page| page).await?),
        (&Method::GET, "logout") => return Ok(accounts.end(request)),
        _ => {}
    }

    let before = login.ok_or(Error::LoggedOut)?;
    let mut login = before.clone();
    let files = files(google, &mut login, request).await;
    let mut answer = files.unwrap_or_else(|error| refuse(&error, request));
    // Google may have given a new one on the way, whatever came of what it was for
    if login != before {
        accounts.remember(&login, answer.headers_mut());
    }
    Ok(answer)
}

async fn files(google: &Google, login: &mut Login, request: &Request) -> Result<Answer, Error> {
    let (kind, name) = match within(request).split_once('/') {
        Some((kind, name)) => (kind, Some(name)),
        None => (within(request), None),
    };
    let kind = match kind {
        "fuiz" => Kind::Quiz,
        "reports" => Kind::Report,
        "images" => Kind::Picture,
        _ => return Err(Error::NotFound),
    };
    let name = name.map(|name| percent_decode_str(name).decode_utf8_lossy().into_owned());
    let mut drive = google.drive(login);
    let Some(name) = name else {
        return match (request.method(), kind) {
            (&Method::GET, Kind::Quiz | Kind::Report) => files::list(&mut drive, kind).await,
            _ => Err(Error::NotFound),
        };
    };

    let asked = Params::new(request.uri().query().unwrap_or_default());
    let replaces = asked.get("replaces");
    let body = request.body();
    match *request.method() {
        Method::GET => files::read(&mut drive, kind, &name).await,
        Method::HEAD => files::exists(&mut drive, kind, &name).await,
        Method::POST => files::create(&mut drive, &name, Upload::new(kind, body)?).await,
        Method::PUT if kind != Kind::Picture => {
            files::replace(&mut drive, &name, Upload::new(kind, body)?, replaces).await
        }
        Method::DELETE if kind != Kind::Picture => files::delete(&mut drive, kind, &name, replaces).await,
        _ => Err(Error::NotFound),
    }
}

#[cfg(test)]
mod tests;
