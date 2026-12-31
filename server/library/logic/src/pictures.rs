//! Finds free pictures in Openverse, a catalogue of them that belongs to WordPress.

use std::{sync::LazyLock, time::Duration};

use fuiz_protocol::library::{FoundPicture, FoundPictures};
use regex::Regex;
use reqwest::StatusCode;
use serde::{Deserialize, Serialize};
use subtle::ConstantTimeEq;
use thiserror::Error;

use crate::{Notes, query::Params};

const OPENVERSE: &str = "https://api.openverse.org/v1/";

/// How many fill the panel they are shown in.
const PAGE_SIZE: u32 = 12;
/// Openverse has nothing past this page.
const LAST_PAGE: u32 = 20;
/// The longest search, in letters.
const MAX_WORDS_LENGTH: usize = 100;

/// How long Openverse has to answer.
const PATIENCE: Duration = Duration::from_secs(10);

/// What the token is kept under. Others keep things in the same place, but under ids.
const TOKEN: &str = "openverse-token";
/// So many seconds before it ends a token isn't used anymore, so that it doesn't on the way.
const MARGIN: u64 = 60;
/// Cloudflare keeps nothing for less than so many seconds.
const SHORTEST: u64 = 60;

/// Why there are no pictures.
#[derive(Debug, Error)]
pub enum Error {
    /// It isn't something that can be searched for
    #[error("nothing to search for")]
    BadRequest,
    /// Whoever asked has no right to
    #[error("not allowed")]
    NotAllowed,
    /// Openverse can't be reached, or says nothing useful
    #[error("Openverse can't be reached: {0}")]
    Unreachable(#[from] reqwest::Error),
}

impl Error {
    /// What that is in HTTP.
    pub fn status_code(&self) -> u16 {
        match self {
            Self::BadRequest => 400,
            Self::NotAllowed => 401,
            Self::Unreachable(_) => 502,
        }
    }
}

/// How long a page of pictures may be kept: it hardly changes, and searches are limited.
pub const CACHE_CONTROL: &str = "public, max-age=86400";

/// Searches in the name of whoever runs this server. Without an account Openverse answers ten
/// searches a day, so there is no search until someone has [one](https://api.openverse.org/v1/#tag/auth).
#[derive(Debug, Clone)]
pub struct Pictures {
    openverse: String,
    id: String,
    secret: String,
    http: reqwest::Client,
}

/// A token as Openverse gives it.
#[derive(Deserialize)]
struct Given {
    access_token: String,
    /// In seconds
    expires_in: u64,
}

/// A token as it is written down.
#[derive(Serialize, Deserialize)]
struct Token {
    value: String,
}

impl Pictures {
    /// With an account, unless either half of it is empty.
    pub fn new(id: String, secret: String) -> Option<Self> {
        (!id.is_empty() && !secret.is_empty()).then(|| Self {
            openverse: OPENVERSE.to_owned(),
            id,
            secret,
            http: reqwest::Client::new(),
        })
    }

    /// The pictures for `?q=` on the `page` that is asked for.
    ///
    /// # Errors
    ///
    /// When there is nothing to search for, or Openverse doesn't answer.
    pub async fn search(&self, notes: &impl Notes, asked: &str) -> Result<FoundPictures, Error> {
        let params = Params::new(asked);
        let words = params.get("q").unwrap_or_default().trim();
        let words: String = words.chars().take(MAX_WORDS_LENGTH).collect();
        let page = params.get("page").map_or(Ok(1), str::parse);
        let page = page.ok().filter(|page| (1..=LAST_PAGE).contains(page));
        let Some(page) = page.filter(|_| !words.is_empty()) else {
            return Err(Error::BadRequest);
        };

        let kept = notes.read(TOKEN).await;
        let kept = kept.and_then(|kept| serde_json::from_str::<Token>(&kept).ok());
        let response = match kept {
            Some(token) => Some(self.ask(&words, page, &token.value).await?),
            None => None,
        };
        let response = match response {
            Some(response) if response.status() != StatusCode::UNAUTHORIZED => response,
            _ => self.ask(&words, page, &self.new_token(notes).await?).await?,
        };
        let found: Results = response.error_for_status()?.json().await?;
        Ok(FoundPictures {
            pictures: found.results.into_iter().filter_map(Picture::offered).collect(),
            more: page < found.page_count.min(LAST_PAGE),
        })
    }

    async fn ask(&self, words: &str, page: u32, token: &str) -> reqwest::Result<reqwest::Response> {
        self.http
            .get(format!("{}images/", self.openverse))
            .query(&[
                ("q", words),
                // In the public domain. Others would have to be credited wherever the quiz goes.
                ("license", "cc0,pdm"),
                ("page", &page.to_string()),
                ("page_size", &PAGE_SIZE.to_string()),
            ])
            .bearer_auth(token)
            .timeout(PATIENCE)
            .send()
            .await
    }

    /// Openverse gives out a few tokens an hour to each address, and on Cloudflare many sites share
    /// one. So a scheduled job on GitLab gets them for fuiz.org and [brings](Self::bring) them. A
    /// server with an address of its own can simply ask.
    async fn new_token(&self, notes: &impl Notes) -> reqwest::Result<String> {
        let given: Given = self
            .http
            .post(format!("{}auth_tokens/token/", self.openverse))
            .form(&[
                ("grant_type", "client_credentials"),
                ("client_id", &self.id),
                ("client_secret", &self.secret),
            ])
            .timeout(PATIENCE)
            .send()
            .await?
            .error_for_status()?
            .json()
            .await?;
        keep(notes, &given).await;
        Ok(given.access_token)
    }

    /// Takes a token just as Openverse gave it, from who has the secret that this has as well:
    /// `Authorization: Bearer <secret>`.
    ///
    /// # Errors
    ///
    /// When it is from someone else, or no token.
    pub async fn bring(&self, notes: &impl Notes, authorization: &str, body: &[u8]) -> Result<(), Error> {
        let expected = format!("Bearer {}", self.secret);
        if !bool::from(expected.as_bytes().ct_eq(authorization.as_bytes())) {
            return Err(Error::NotAllowed);
        }
        let given: Given = serde_json::from_slice(body).map_err(|_| Error::BadRequest)?;
        if given.access_token.is_empty() || !keep(notes, &given).await {
            return Err(Error::BadRequest);
        }
        Ok(())
    }
}

/// Writes down a token, unless it ends too soon for that.
async fn keep(notes: &impl Notes, given: &Given) -> bool {
    let seconds = given.expires_in.saturating_sub(MARGIN);
    let token = Token {
        value: given.access_token.clone(),
    };
    let Some(text) = serde_json::to_string(&token).ok().filter(|_| seconds >= SHORTEST) else {
        return false;
    };
    notes.write(TOKEN, text, seconds).await;
    true
}

#[derive(Deserialize)]
struct Results {
    page_count: u32,
    results: Vec<Picture>,
}

/// What Openverse says of a picture, as far as it matters here.
#[derive(Clone, Deserialize)]
struct Picture {
    id: String,
    title: Option<String>,
    url: String,
    width: Option<u32>,
    height: Option<u32>,
    #[serde(default)]
    mature: bool,
    #[serde(default, rename = "unstable__sensitivity")]
    sensitivity: Vec<serde::de::IgnoredAny>,
}

const WIKIMEDIA_SITE: &str = "https://upload.wikimedia.org/";
const WIKIMEDIA: &str = "https://upload.wikimedia.org/wikipedia/commons/";

/// Widths Wikimedia makes smaller copies in. It refuses others.
const SMALL: u32 = 330;
const LARGE: u32 = 1280;

impl Picture {
    /// As it is offered here, or nothing for one that can't be.
    fn offered(self) -> Option<FoundPicture> {
        if self.mature || !self.sensitivity.is_empty() {
            return None;
        }
        let shape = match (self.width, self.height) {
            (Some(width @ 1..), Some(height @ 1..)) => f64::from(width) / f64::from(height),
            _ => 1.5,
        };
        // Wikimedia doesn't let Openverse make copies of its pictures, but has its own
        let (small, large) = if self.url.starts_with(WIKIMEDIA_SITE) {
            let copy = |size| wikimedia_copy(&self.url, self.width.unwrap_or(0), size);
            (copy(SMALL)?, copy(LARGE)?)
        } else {
            let small = format!("{OPENVERSE}images/{}/thumb/", self.id);
            let large = format!("{small}?full_size=true");
            (small, large)
        };
        Some(FoundPicture {
            title: self.title.unwrap_or_default().trim().to_owned(),
            shape,
            small,
            large,
        })
    }
}

/// Where Wikimedia has a picture that is `width` wide, at most `size` wide.
fn wikimedia_copy(url: &str, width: u32, size: u32) -> Option<String> {
    /// `a/ab/Name.png`, with the kinds of file that have copies named alike
    static PATH: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(r"(?i)^[0-9a-f]/[0-9a-f]{2}/([^/]+\.(?:png|jpe?g|gif|webp|(svg)))$").expect("it is right here")
    });
    let path = url.strip_prefix(WIKIMEDIA)?.split('?').next()?;
    let parts = PATH.captures(path)?;
    let name = &parts[1];
    let is_drawing = parts.get(2).is_some();
    // There are no copies larger than the picture itself, other than of a drawing
    if !is_drawing && width <= size {
        return Some(format!("{WIKIMEDIA}{path}"));
    }
    let ending = if is_drawing { ".png" } else { "" };
    Some(format!("{WIKIMEDIA}thumb/{path}/{size}px-{name}{ending}"))
}

#[cfg(test)]
mod tests {
    use std::{cell::RefCell, collections::HashMap};

    use serde_json::json;
    use wiremock::{
        Mock, MockServer, ResponseTemplate,
        matchers::{bearer_token, body_string_contains, method, path, query_param},
    };

    use super::*;

    #[derive(Default)]
    struct Pad(RefCell<HashMap<String, (String, u64)>>);

    impl Notes for Pad {
        async fn read(&self, name: &str) -> Option<String> {
            self.0.borrow().get(name).map(|(text, _)| text.clone())
        }

        async fn write(&self, name: &str, text: String, seconds: u64) {
            self.0.borrow_mut().insert(name.to_owned(), (text, seconds));
        }
    }

    /// Openverse, which takes only the token `good`, and gives it out so many times.
    async fn openverse(gives: u64) -> (MockServer, Pictures) {
        let server = MockServer::start().await;
        let answer = |status, body| ResponseTemplate::new(status).set_body_json(body);
        Mock::given(method("POST"))
            .and(path("/auth_tokens/token/"))
            .and(body_string_contains("client_id=me&client_secret=secret"))
            .respond_with(answer(200, json!({"access_token": "good", "expires_in": 43200})))
            .expect(gives)
            .mount(&server)
            .await;
        let picture = json!({"id": "b3a", "title": "Sun", "url": "https://a.org/a.jpg", "width": 2, "height": 1});
        Mock::given(path("/images/"))
            .and(bearer_token("good"))
            .and(query_param("license", "cc0,pdm"))
            .respond_with(answer(200, json!({"page_count": 2, "results": [picture]})))
            .mount(&server)
            .await;
        Mock::given(path("/images/"))
            .respond_with(answer(401, json!({})))
            .with_priority(9)
            .mount(&server)
            .await;
        let pictures = Pictures {
            openverse: format!("{}/", server.uri()),
            ..Pictures::new("me".to_owned(), "secret".to_owned()).unwrap()
        };
        (server, pictures)
    }

    #[tokio::test]
    async fn a_token_is_asked_for_once() {
        let (_server, pictures) = openverse(1).await;
        let pad = Pad::default();
        let found = pictures.search(&pad, "q=sun").await.unwrap();
        assert_eq!((found.pictures.len(), found.more), (1, true));
        assert!(!pictures.search(&pad, "q=sun&page=2").await.unwrap().more);
        // It is forgotten a little before it ends
        assert_eq!(pad.0.borrow()[TOKEN].1, 43140);
    }

    #[tokio::test]
    async fn a_token_that_is_refused_makes_way_for_another() {
        let (_server, pictures) = openverse(1).await;
        let pad = Pad::default();
        pad.write(TOKEN, r#"{"value":"old","until":1}"#.to_owned(), 100).await;
        assert!(pictures.search(&pad, "q=sun").await.is_ok());
        assert_eq!(pad.read(TOKEN).await.unwrap(), r#"{"value":"good"}"#);
    }

    #[tokio::test]
    async fn a_token_is_taken_only_from_who_has_the_secret() {
        let (_server, pictures) = openverse(0).await;
        let pad = Pad::default();
        let good = br#"{"access_token":"good","expires_in":43200}"#;
        let bring = async |authorization, body: &[u8]| {
            let brought = pictures.bring(&pad, authorization, body).await;
            brought.map_err(|error| error.status_code())
        };
        assert_eq!(bring("Bearer guess", good).await, Err(401));
        assert_eq!(bring("", good).await, Err(401));
        assert_eq!(
            bring("Bearer secret", br#"{"detail":"Too many requests"}"#).await,
            Err(400)
        );
        assert_eq!(
            bring("Bearer secret", br#"{"access_token":"good","expires_in":70}"#).await,
            Err(400)
        );
        assert_eq!(pad.read(TOKEN).await, None);

        assert_eq!(bring("Bearer secret", good).await, Ok(()));
        assert!(pictures.search(&pad, "q=sun").await.is_ok());
    }

    #[tokio::test]
    async fn only_a_search_for_something_is_passed_on() {
        let (server, pictures) = openverse(0).await;
        for asked in ["", "q=+", "q=sun&page=0", "q=sun&page=21", "q=sun&page=x"] {
            let error = pictures.search(&Pad::default(), asked).await.unwrap_err();
            assert_eq!(error.status_code(), 400, "{asked}");
        }
        assert!(server.received_requests().await.unwrap().is_empty());
        assert!(Pictures::new("me".to_owned(), String::new()).is_none());
    }

    fn picture(url: &str, width: u32) -> Picture {
        Picture {
            id: "b3a".to_owned(),
            title: Some(" Volcano ".to_owned()),
            url: url.to_owned(),
            width: Some(width),
            height: Some(310),
            mature: false,
            sensitivity: Vec::new(),
        }
    }

    #[test]
    fn pictures_come_by_way_of_openverse() {
        let offered = picture("https://live.staticflickr.com/1/8.jpg", 620).offered().unwrap();
        assert_eq!(
            offered,
            FoundPicture {
                title: "Volcano".to_owned(),
                shape: 2.0,
                small: "https://api.openverse.org/v1/images/b3a/thumb/".to_owned(),
                large: "https://api.openverse.org/v1/images/b3a/thumb/?full_size=true".to_owned(),
            }
        );
    }

    #[test]
    fn pictures_of_wikimedia_come_from_there_in_a_size_it_has() {
        let offered = |path: &str, width| {
            let offered = picture(&format!("{WIKIMEDIA}{path}"), width).offered()?;
            let short = |url: String| url.strip_prefix(WIKIMEDIA).unwrap().to_owned();
            Some((short(offered.small), short(offered.large)))
        };
        let both = |small: &str, large: &str| Some((small.to_owned(), large.to_owned()));
        assert_eq!(
            offered("4/4a/Flag_%282024%29.svg", 900),
            both(
                "thumb/4/4a/Flag_%282024%29.svg/330px-Flag_%282024%29.svg.png",
                "thumb/4/4a/Flag_%282024%29.svg/1280px-Flag_%282024%29.svg.png"
            )
        );
        assert_eq!(
            offered("3/31/Cell.jpg?utm=a", 1102),
            both("thumb/3/31/Cell.jpg/330px-Cell.jpg", "3/31/Cell.jpg")
        );
        assert_eq!(offered("3/31/Cell.pdf", 900), None);
        assert!(
            picture("https://upload.wikimedia.org/other/3/31/Cell.jpg", 900)
                .offered()
                .is_none()
        );
    }

    #[test]
    fn pictures_for_adults_are_left_out() {
        let good = picture("https://a.org/a.jpg", 620);
        let mature = Picture {
            mature: true,
            ..good.clone()
        };
        let sensitive = Picture {
            sensitivity: vec![serde::de::IgnoredAny],
            ..good
        };
        assert!(mature.offered().is_none());
        assert!(sensitive.offered().is_none());
    }
}
