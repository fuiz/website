//! Keeps a copy of someone's quizzes and reports in their own Google Drive or OneDrive, in a folder
//! there that is for this site. Nothing of it stays on the server: what lets it in there is in a
//! cookie that comes with each request.
//!
//! This is what the backup does wherever it runs. The server around it passes on every request to
//! one of the [`PLACES`], and sends back the answer.

mod account;
mod files;
mod google;
mod onedrive;

use account::{Account, Cloud};
use files::{Kind, Storage, Upload};
use http::{HeaderValue, Method, StatusCode, header};
use percent_encoding::percent_decode_str;
use serde_json::json;
use server_common::{
    Answer, Params, Request, json,
    login::{self, Credentials},
    refusal,
};
use thiserror::Error;

const GOOGLE: &str = "/api/gdrive";
const ONEDRIVE: &str = "/api/onedrive";

/// Where this is on the site.
pub const PLACES: [&str; 2] = [GOOGLE, ONEDRIVE];

/// Why something couldn't be done.
#[derive(Debug, Error)]
enum Error {
    #[error("{0}")]
    BadRequest(&'static str),
    /// Logging in again helps, and nothing else does
    #[error("not logged in")]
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
    /// Someone changed the file themselves
    #[error("what is in the file makes no sense")]
    Damaged,
    #[error("the files can't be reached: {0}")]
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
            Self::Damaged | Self::Unreachable(_) => StatusCode::BAD_GATEWAY,
        }
    }
}

fn refuse(error: &Error, request: &Request) -> Answer {
    if let Error::Unreachable(_) | Error::Login(login::Error::Unreachable(_)) = error {
        log::error!("{} {}: {error}", request.method(), place(request));
    }
    refusal(error.status(), error)
}

/// Backs up to people's own clouds, in the name of a site that those know.
#[derive(Debug, Clone)]
pub struct Backup {
    google: Option<Cloud>,
    onedrive: Option<Cloud>,
}

impl Backup {
    /// With what each cloud knows this site by. Without all of that it isn't offered.
    pub fn new(google: Credentials, onedrive: Credentials) -> Self {
        Self {
            google: google.are_complete().then(|| google::cloud(google)),
            onedrive: onedrive.are_complete().then(|| onedrive::cloud(onedrive)),
        }
    }

    /// Answers a request to somewhere in one of the [`PLACES`].
    pub async fn answer(&self, request: &Request) -> Answer {
        let cloud = match place(request) {
            ONEDRIVE => &self.onedrive,
            _ => &self.google,
        };
        let answer = match cloud {
            Some(cloud) => route(cloud, request).await,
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

/// Which of the [`PLACES`] this is for.
fn place(request: &Request) -> &'static str {
    let path = request.uri().path();
    PLACES
        .into_iter()
        .find(|place| path.starts_with(place))
        .unwrap_or_default()
}

/// The part of the address after that.
fn within(request: &Request) -> &str {
    request.uri().path()[place(request).len()..].trim_matches('/')
}

/// Whether there is a backup here, and whether they are logged in to it.
fn status(available: bool, authenticated: bool) -> Answer {
    json(&json!({ "authenticated": authenticated, "available": available }))
}

async fn route(cloud: &Cloud, request: &Request) -> Result<Answer, Error> {
    let accounts = &cloud.accounts;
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
    let account = Account {
        cloud,
        login: &mut login,
    };
    let files = match place(request) {
        ONEDRIVE => files(&mut onedrive::Drive(account), request).await,
        _ => files(&mut google::Drive(account), request).await,
    };
    let mut answer = files.unwrap_or_else(|error| refuse(&error, request));
    // There may be a new one on the way, whatever came of what it was for
    if login != before {
        accounts.remember(&login, answer.headers_mut());
    }
    Ok(answer)
}

async fn files(storage: &mut impl Storage, request: &Request) -> Result<Answer, Error> {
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
    let Some(name) = name else {
        return match (request.method(), kind) {
            (&Method::GET, Kind::Quiz | Kind::Report) => files::list(storage, kind).await,
            _ => Err(Error::NotFound),
        };
    };
    let name = &percent_decode_str(name).decode_utf8_lossy();

    let asked = Params::new(request.uri().query().unwrap_or_default());
    let replaces = asked.get("replaces");
    let body = request.body();
    match *request.method() {
        Method::GET => files::read(storage, kind, name).await,
        Method::HEAD => files::exists(storage, kind, name).await,
        Method::POST => files::create(storage, name, &Upload::new(kind, body)?).await,
        Method::PUT if kind != Kind::Picture => {
            files::replace(storage, name, &Upload::new(kind, body)?, replaces).await
        }
        Method::DELETE if kind != Kind::Picture => files::delete(storage, kind, name, replaces).await,
        _ => Err(Error::NotFound),
    }
}

#[cfg(test)]
mod tests;
