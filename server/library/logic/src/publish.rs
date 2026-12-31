//! Sends a quiz to be taken into the library: as a merge request on GitLab, by the one who made
//! it. Once that is merged, the quiz is in the repository, and [comes from there](crate::Task).

use std::{collections::BTreeMap, time::Duration};

use bytes::Bytes;
use fuiz_protocol::library::Publishing;
use futures_channel::mpsc;
use futures_util::FutureExt;
use http::StatusCode;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use server_common::{Answer, Body, text};
use thiserror::Error;
use uuid::Uuid;

use crate::{
    Host, Repository, content,
    gitlab::{self, GitLab, Submission},
    images,
    paths::{COMMUNITY, CONFIG},
};

/// What everything published here may be used under. People agree to it before.
const LICENSE: &str = "CC BY 4.0";

/// The largest quiz that can be published, in bytes, with its pictures.
const LARGEST: usize = 25 << 20;

/// Somebody watches this, but it takes long enough to wait for when GitLab is busy.
const LONGEST_WAIT: Duration = Duration::from_secs(60);

const KEYWORDS: &str = "Give sixteen keywords of the following user content to aid users find it while searching, \
    as a JSON array no other system text ever";

/// Why a quiz can't be published as it was sent.
#[derive(Debug, Error, PartialEq, Eq)]
pub(crate) enum Error {
    #[error("too_big")]
    TooBig,
    #[error("invalid_fuiz")]
    NoQuiz,
    #[error("invalid_cover")]
    NoCover,
}

impl Error {
    pub(crate) fn status(&self) -> StatusCode {
        match self {
            Self::TooBig => StatusCode::PAYLOAD_TOO_LARGE,
            Self::NoQuiz | Self::NoCover => StatusCode::BAD_REQUEST,
        }
    }
}

/// A quiz on its way to the library.
#[derive(Debug, Clone)]
pub(crate) struct Quiz {
    /// Its `config.toml`, other than the license and the keywords
    config: String,
    about: About,
    /// Its pictures in base64, by their names
    pictures: BTreeMap<String, Bytes>,
}

/// What matters here of a `config.toml`.
#[derive(Debug, Clone, Deserialize)]
struct About {
    author: String,
    language: String,
    #[serde(default)]
    subjects: Vec<String>,
    #[serde(default)]
    grades: Vec<String>,
    cover: Option<Value>,
    config: Value,
    /// These are added here
    license: Option<Value>,
    keywords: Option<Value>,
}

impl About {
    fn title(&self) -> &str {
        self.config["title"].as_str().unwrap_or_default()
    }

    fn slides(&self) -> usize {
        self.config["slides"].as_array().map_or(0, Vec::len)
    }
}

impl Quiz {
    /// Reads `{"config": "<TOML>", "files": {"<name>": "<base64>"}}`.
    pub(crate) fn read(sent: &Bytes) -> Result<Self, Error> {
        #[derive(Deserialize)]
        struct Sent<'a> {
            config: String,
            /// Not copied, as they can be large
            #[serde(borrow)]
            files: BTreeMap<&'a str, &'a str>,
        }
        if sent.len() > LARGEST {
            return Err(Error::TooBig);
        }
        let Sent { config, files } = serde_json::from_slice(sent).map_err(|_| Error::NoQuiz)?;
        let about: About = toml::from_str(&config).map_err(|_| Error::NoQuiz)?;
        let named = [about.title(), &about.author, &about.language];
        let has_all = named.iter().all(|name| !name.trim().is_empty()) && about.slides() > 0;
        let is_sound = about.license.is_none() && about.keywords.is_none();
        if !has_all || !is_sound || !files.keys().all(|name| images::is_file(name)) {
            return Err(Error::NoQuiz);
        }
        let cover = about.cover.as_ref().filter(|cover| **cover != Value::Bool(false));
        if !cover.is_none_or(|cover| cover["url"].as_str().is_some_and(|url| files.contains_key(url))) {
            return Err(Error::NoCover);
        }
        let pictures = files.into_iter();
        let pictures = pictures.map(|(name, picture)| (name.to_owned(), sent.slice_ref(picture.as_bytes())));
        Ok(Self {
            pictures: pictures.collect(),
            config,
            about,
        })
    }

    /// The same whenever it is sent, so that trying again after a problem goes on with the same
    /// submission rather than start another. The keywords come out different every time.
    fn id(&self) -> Uuid {
        Uuid::new_v5(&Uuid::NAMESPACE_DNS, self.config.as_bytes())
    }

    /// All of its files in one commit, so either all of them are there or none. In JSON, for GitLab.
    fn commit(&self, branch: &str, keywords: &[String]) -> Vec<u8> {
        #[derive(Serialize)]
        struct Commit<'a> {
            branch: &'a str,
            commit_message: String,
            actions: Vec<Action<'a>>,
        }
        #[derive(Serialize)]
        struct Action<'a> {
            action: &'static str,
            file_path: String,
            content: &'a str,
            encoding: &'static str,
        }

        let id = self.id();
        let action = |name: &str, content, encoding| Action {
            action: "create",
            file_path: format!("{COMMUNITY}/{id}/{name}"),
            content,
            encoding,
        };
        // A list and a string are the same in TOML as in JSON
        let config = format!(
            "license = {}\nkeywords = {}\n{}",
            json!(LICENSE),
            json!(keywords),
            self.config
        );
        let pictures = self.pictures.iter().map(|(name, picture)| {
            let picture = std::str::from_utf8(picture).expect("it was a string");
            action(name, picture, "base64")
        });
        let commit = Commit {
            branch,
            commit_message: format!("Add fuiz: {} ({} files)", self.about.title(), self.pictures.len() + 1),
            actions: [action(CONFIG, &config, "text")].into_iter().chain(pictures).collect(),
        };
        serde_json::to_vec(&commit).expect("it is all text")
    }

    /// What those read who decide whether it is taken into the library.
    fn description(&self) -> String {
        let about = &self.about;
        let list = |list: &[String]| match list {
            [] => "None".to_owned(),
            list => list.join(", "),
        };
        let cover = match &about.cover {
            None => "first slide image",
            Some(cover) => cover["url"].as_str().unwrap_or("none"),
        };
        format!(
            "## Fuiz Submission\n\n\
            **Title:** {}\n\n\
            **Author:** {}\n\n\
            **Language:** {}\n\n\
            **Subjects:** {}\n\n\
            **Grades:** {}\n\n\
            **License:** {LICENSE}, agreed to when submitting\n\n\
            ### Details\n\
            - **Slides:** {}\n\
            - **Fuiz ID:** {}\n\
            - **Images:** {} file(s)\n\
            - **Cover:** {cover}\n\n\
            ---\n\
            *This PR was automatically created by the Fuiz publishing system.*\n\
            *Merge this PR to publish the fuiz to the public library.*",
            about.title(),
            about.author,
            about.language,
            list(&about.subjects),
            list(&about.grades),
            about.slides(),
            self.id(),
            self.pictures.len(),
        )
    }
}

/// The title of the merge request for a quiz.
pub(crate) fn request_title(title: &str) -> String {
    format!("[Submission] {title}")
}

/// Words to find a quiz by. It does without them when there is no model to ask, or it says
/// something else.
async fn keywords(host: &impl Host, quiz: &Quiz) -> Vec<String> {
    let about = content::titles(&quiz.about.config).join("\n");
    let Some(answer) = host.think(KEYWORDS, &about).await else {
        return Vec::new();
    };
    // Some put the list in an object, as in `{"keywords": [...]}`
    let list = match serde_json::from_str(&answer) {
        Ok(Value::Object(object)) => object.into_iter().map(|(_, value)| value).find(Value::is_array),
        list => list.ok(),
    };
    let keywords = list.and_then(|list| serde_json::from_value(list).ok());
    if keywords.is_none() {
        log::warn!("The model gave no list of keywords: {answer}");
    }
    keywords.unwrap_or_default()
}

/// Publishing again after it stopped halfway goes on in the same branch, where some of it may be
/// done already. GitLab refuses to do that part twice, which is fine.
fn unless_done(result: Result<(), gitlab::Error>) -> Result<(), gitlab::Error> {
    match result {
        Err(gitlab::Error::Refused { text, .. }) if text.contains("already exists") => Ok(()),
        result => result,
    }
}

/// The number of the merge request there is already, if that is why GitLab refused another.
fn already_open(error: &gitlab::Error) -> Option<u32> {
    let gitlab::Error::Refused { text, .. } = error else {
        return None;
    };
    let (_, after) = text.split_once("Another open merge request already exists")?;
    let (_, number) = after.split_once('!')?;
    let end = number.find(|letter: char| !letter.is_ascii_digit());
    number[..end.unwrap_or(number.len())].parse().ok()
}

async fn send<H: Host>(gitlab: &GitLab<'_, H>, quiz: Quiz, say: impl Fn(Publishing)) -> Result<String, gitlab::Error> {
    say(Publishing::Keywords);
    let keywords = keywords(gitlab.host, &quiz).await;
    say(Publishing::Fork);
    let (fork, upstream) = gitlab.fork().await?;
    say(Publishing::Branch);
    let branch = &format!("submission/{}", quiz.id());
    unless_done(gitlab.branch(fork, branch).await)?;
    say(Publishing::Files);
    let commit = quiz.commit(branch, &keywords);
    unless_done(gitlab.commit(fork, commit).await)?;
    say(Publishing::MergeRequest);
    let submission = Submission {
        fork,
        upstream,
        branch,
        title: &request_title(quiz.about.title()),
        description: &quiz.description(),
    };
    match gitlab.submit(&submission).await {
        Ok(request) => Ok(request.url),
        Err(error) => {
            let Repository { site, project, .. } = gitlab.repository;
            let open = already_open(&error).ok_or(error)?;
            Ok(format!("{site}/{project}/-/merge_requests/{open}"))
        }
    }
}

/// Publishes a quiz in the name of whoever the token belongs to, and tells how far that is, a line
/// of JSON at a time. It goes on when nobody listens anymore.
pub(crate) fn publish(
    host: &impl Host,
    http: reqwest::Client,
    repository: Repository,
    token: String,
    quiz: Quiz,
) -> Answer {
    let (sender, receiver) = mpsc::unbounded();
    let say = move |step: Publishing| {
        let mut line = serde_json::to_vec(&step).expect("it can be written as JSON");
        line.push(b'\n');
        // Nobody listens anymore when this fails
        let _ = sender.unbounded_send(Ok(Bytes::from(line)));
    };
    let work = {
        let host = host.clone();
        async move {
            let gitlab = GitLab {
                host: &host,
                http: &http,
                repository: &repository,
                token: &token,
                longest_wait: LONGEST_WAIT,
            };
            let sent = send(&gitlab, quiz, &say).await;
            say(sent.map_or_else(
                |error| {
                    log::error!("A quiz couldn't be published: {error}");
                    Publishing::Failed
                },
                Publishing::Done,
            ));
        }
    };
    host.spawn(work.boxed_local());
    text("application/x-ndjson", Body::Stream(Box::pin(receiver)))
}
