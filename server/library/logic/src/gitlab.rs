//! The parts of [GitLab's API](https://docs.gitlab.com/api/rest/) that the library needs.

use std::{collections::HashMap, time::Duration};

use http::{StatusCode, header};
use percent_encoding::{NON_ALPHANUMERIC, utf8_percent_encode};
use reqwest::{RequestBuilder, Response};
use serde::{Deserialize, de::DeserializeOwned};
use serde_json::json;
use thiserror::Error;
use time::OffsetDateTime;

use crate::{Host, Repository};

/// How long GitLab has to answer.
const PATIENCE: Duration = Duration::from_secs(60);

/// How often something is tried when there were too many requests.
const TRIES: u32 = 5;

/// The most that GitLab lists at a time.
const PAGE: usize = 100;

/// How often to look whether a new fork is ready, and how long to wait in between.
const FORK_LOOKS: u32 = 30;
const FORK_WAIT: Duration = Duration::from_secs(2);

/// The least that lets someone do anything in a project.
const OWNER: u32 = 50;

#[derive(Debug, Error)]
pub enum Error {
    /// There were too many requests. It takes more again after so many seconds
    #[error("GitLab wants no more requests for {seconds}s")]
    TooMany { seconds: u64 },
    #[error("GitLab said {status}: {text}")]
    Refused { status: StatusCode, text: String },
    #[error("GitLab can't be reached: {0}")]
    Unreachable(#[from] reqwest::Error),
    #[error("GitLab didn't say what was expected: {0}")]
    Odd(&'static str),
}

/// GitLab, as someone who is logged in there.
pub struct GitLab<'a, H> {
    pub host: &'a H,
    pub http: &'a reqwest::Client,
    pub repository: &'a Repository,
    /// Lets this into their account. Without it, only what everyone may see is seen
    pub token: &'a str,
    /// When there were too many requests, it is tried again after a wait of up to this long
    pub longest_wait: Duration,
}

/// A directory, and the hash of all that is in it.
#[derive(Debug, Clone, Deserialize, PartialEq, Eq)]
pub struct Directory {
    pub path: String,
    #[serde(rename = "id")]
    pub hash: String,
}

/// A commit, and when it was made.
#[derive(Debug, Clone, Deserialize)]
pub struct Commit {
    pub id: String,
    #[serde(rename = "committed_date", with = "time::serde::rfc3339")]
    pub date: OffsetDateTime,
}

/// A request to take something into the library.
#[derive(Debug, Clone, Deserialize, PartialEq, Eq)]
pub struct MergeRequest {
    pub title: String,
    #[serde(rename = "web_url")]
    pub url: String,
}

/// Something in a project's own copy of the library, on its way to the library itself.
pub struct Submission<'a> {
    pub fork: u32,
    pub upstream: u32,
    pub branch: &'a str,
    pub title: &'a str,
    pub description: &'a str,
}

#[derive(Deserialize)]
struct Project {
    id: u32,
    import_status: Option<String>,
}

impl Project {
    fn is_ready(&self) -> bool {
        matches!(self.import_status.as_deref(), None | Some("finished" | "none"))
    }
}

fn encoded(text: &str) -> String {
    utf8_percent_encode(text, NON_ALPHANUMERIC).to_string()
}

impl<H: Host> GitLab<'_, H> {
    fn api(&self, path: &str) -> String {
        format!("{}/api/v4/{path}", self.repository.site)
    }

    /// Somewhere in the library's own repository.
    fn library(&self, path: &str) -> String {
        self.api(&format!("projects/{}{path}", encoded(&self.repository.project)))
    }

    fn get(&self, address: String) -> RequestBuilder {
        self.http.get(address)
    }

    /// Asks, and asks again when there were too many requests. GitLab does nothing about those, so
    /// that is fine also for something that changes something.
    async fn ask(&self, request: RequestBuilder) -> Result<Response, Error> {
        let request = request.timeout(PATIENCE);
        let request = match self.token {
            "" => request,
            token => request.bearer_auth(token),
        };
        let mut tried = 0;
        loop {
            let again = request.try_clone().ok_or(Error::Odd("it can only be asked once"))?;
            let response = again.send().await.map_err(reqwest::Error::without_url)?;
            if response.status() != StatusCode::TOO_MANY_REQUESTS {
                return Ok(response);
            }
            tried += 1;
            let asked = response.headers().get(header::RETRY_AFTER);
            let asked = asked.and_then(|value| value.to_str().ok()?.parse().ok());
            let seconds = asked.filter(|&seconds| seconds > 0).unwrap_or(1 << tried);
            let wait = Duration::from_secs(seconds);
            if wait > self.longest_wait || tried == TRIES {
                return Err(Error::TooMany { seconds });
            }
            self.host.wait(wait).await;
        }
    }

    async fn answer(&self, request: RequestBuilder) -> Result<Response, Error> {
        let response = self.ask(request).await?;
        let status = response.status();
        if status.is_success() {
            return Ok(response);
        }
        let text = response.text().await?;
        Err(Error::Refused { status, text })
    }

    async fn json<T: DeserializeOwned>(&self, request: RequestBuilder) -> Result<T, Error> {
        let answer = self.answer(request).await?.json().await;
        Ok(answer.map_err(reqwest::Error::without_url)?)
    }

    /// What the one who is logged in calls themselves.
    pub async fn name(&self) -> Result<String, Error> {
        #[derive(Deserialize)]
        struct User {
            name: String,
            username: String,
        }
        let user: User = self.json(self.get(self.api("user"))).await?;
        Ok(if user.name.is_empty() { user.username } else { user.name })
    }

    /// What is in a file, or nothing when there is none. That is the latest unless a commit is given.
    pub async fn file(&self, path: &str, commit: Option<&str>) -> Result<Option<bytes::Bytes>, Error> {
        let address = self.library(&format!("/repository/files/{}/raw", encoded(path)));
        let commit = commit.unwrap_or(&self.repository.branch);
        match self.answer(self.get(address).query(&[("ref", commit)])).await {
            Ok(response) => Ok(Some(response.bytes().await?)),
            Err(Error::Refused {
                status: StatusCode::NOT_FOUND,
                ..
            }) => Ok(None),
            Err(error) => Err(error),
        }
    }

    /// Several files of text at once, by their paths. Those that aren't there are left out, as are
    /// those that didn't come whole.
    pub async fn texts(&self, paths: &[String], commit: &str) -> Result<HashMap<String, String>, Error> {
        #[derive(Deserialize)]
        struct Answer {
            data: Option<Data>,
        }
        #[derive(Deserialize)]
        struct Data {
            project: Option<Project>,
        }
        #[derive(Deserialize)]
        struct Project {
            repository: Repository,
        }
        #[derive(Deserialize)]
        struct Repository {
            blobs: Blobs,
        }
        #[derive(Deserialize)]
        struct Blobs {
            nodes: Vec<Blob>,
        }
        #[derive(Deserialize)]
        #[serde(rename_all = "camelCase")]
        struct Blob {
            path: String,
            /// A number, written as text
            raw_size: serde_json::Value,
            raw_text_blob: Option<String>,
        }

        const QUERY: &str = "query ($project: ID!, $ref: String!, $paths: [String!]!) { \
            project(fullPath: $project) { \
            repository { blobs(ref: $ref, paths: $paths) { nodes { path rawSize rawTextBlob } } } } }";
        let variables = json!({"project": self.repository.project, "ref": commit, "paths": paths});
        let address = format!("{}/api/graphql", self.repository.site);
        let request = self.http.post(address);
        let request = request.json(&json!({"query": QUERY, "variables": variables}));
        let answer: Answer = self.json(request).await?;
        let project = answer.data.and_then(|data| data.project);
        let blobs = project.ok_or(Error::Odd("there is no such project"))?.repository.blobs;
        let whole = blobs.nodes.into_iter().filter_map(|blob| {
            let text = blob.raw_text_blob?;
            let size = blob.raw_size.to_string();
            (size.trim_matches('"') == text.len().to_string()).then_some((blob.path, text))
        });
        Ok(whole.collect())
    }

    /// The commits that changed a file, newest first.
    pub async fn history(&self, path: &str) -> Result<Vec<Commit>, Error> {
        let mut commits = Vec::new();
        for page in 1.. {
            let request = self.get(self.library("/repository/commits")).query(&[
                ("path", path),
                ("ref_name", &self.repository.branch),
                ("per_page", &PAGE.to_string()),
                ("page", &page.to_string()),
            ]);
            let more: Vec<Commit> = self.json(request).await?;
            let is_last = more.len() < PAGE;
            commits.extend(more);
            if is_last {
                break;
            }
        }
        Ok(commits)
    }

    /// Every path that is different between two commits.
    pub async fn changed(&self, from: &str, to: &str) -> Result<Vec<String>, Error> {
        #[derive(Deserialize)]
        struct Comparison {
            diffs: Vec<Change>,
        }
        #[derive(Deserialize)]
        struct Change {
            old_path: String,
            new_path: String,
        }
        let request = self.get(self.library("/repository/compare"));
        let request = request.query(&[("from", from), ("to", to), ("straight", "true")]);
        let comparison: Comparison = self.json(request).await?;
        let paths = comparison.diffs.into_iter();
        Ok(paths.flat_map(|change| [change.old_path, change.new_path]).collect())
    }

    /// The directories in a directory, a page at a time, and whether there may be another page.
    pub async fn directories(&self, path: &str, page: u32, commit: &str) -> Result<(Vec<Directory>, bool), Error> {
        #[derive(Deserialize)]
        struct Item {
            #[serde(rename = "type")]
            kind: String,
            #[serde(flatten)]
            directory: Directory,
        }
        let request = self.get(self.library("/repository/tree")).query(&[
            ("path", path),
            ("ref", commit),
            ("per_page", &PAGE.to_string()),
            ("page", &page.to_string()),
        ]);
        let items: Vec<Item> = self.json(request).await?;
        let more = items.len() == PAGE;
        let directories = items.into_iter().filter(|item| item.kind == "tree");
        Ok((directories.map(|item| item.directory).collect(), more))
    }

    /// The latest commit there is.
    pub async fn latest(&self) -> Result<Commit, Error> {
        let branch = encoded(&self.repository.branch);
        self.json(self.get(self.library(&format!("/repository/commits/{branch}"))))
            .await
    }

    /// The requests of the one who is logged in that weren't answered yet.
    pub async fn waiting(&self) -> Result<Vec<MergeRequest>, Error> {
        let request = self.get(self.library("/merge_requests")).query(&[
            ("state", "opened"),
            ("scope", "created_by_me"),
            ("per_page", &PAGE.to_string()),
        ]);
        self.json(request).await
    }

    /// A copy of the library that belongs to the one who is logged in. It is made when they have
    /// none. Gives the numbers of the copy and of the library itself.
    pub async fn fork(&self) -> Result<(u32, u32), Error> {
        let upstream: Project = self.json(self.get(self.library(""))).await?;
        let forks = self.api(&format!("projects/{}/forks", upstream.id));
        let request = self.get(forks).query(&[("min_access_level", OWNER)]);
        let own: Vec<Project> = self.json(request).await?;
        let fork = if let Some(fork) = own.into_iter().next() {
            fork
        } else {
            let address = self.api(&format!("projects/{}/fork", upstream.id));
            self.json(self.http.post(address).json(&json!({}))).await?
        };
        self.until_ready(&fork).await?;
        Ok((fork.id, upstream.id))
    }

    /// GitLab takes a while to copy a project.
    async fn until_ready(&self, fork: &Project) -> Result<(), Error> {
        if fork.import_status.is_some() && fork.is_ready() {
            return Ok(());
        }
        let address = self.api(&format!("projects/{}", fork.id));
        for _ in 0..FORK_LOOKS {
            let now: Result<Project, _> = self.json(self.get(address.clone())).await;
            if now.is_ok_and(|project| project.is_ready()) {
                return Ok(());
            }
            self.host.wait(FORK_WAIT).await;
        }
        Err(Error::Odd("the copy isn't getting ready"))
    }

    /// Starts a branch in a copy of the library.
    pub async fn branch(&self, fork: u32, name: &str) -> Result<(), Error> {
        let address = self.api(&format!("projects/{fork}/repository/branches"));
        let branch = json!({"branch": name, "ref": self.repository.branch});
        self.answer(self.http.post(address).json(&branch)).await?;
        Ok(())
    }

    /// Makes a commit in a copy of the library, given as JSON.
    pub async fn commit(&self, fork: u32, commit: Vec<u8>) -> Result<(), Error> {
        let address = self.api(&format!("projects/{fork}/repository/commits"));
        let request = self.http.post(address).header(header::CONTENT_TYPE, "application/json");
        self.answer(request.body(commit)).await?;
        Ok(())
    }

    /// Asks for a submission to be taken into the library.
    pub async fn submit(&self, submission: &Submission<'_>) -> Result<MergeRequest, Error> {
        let address = self.api(&format!("projects/{}/merge_requests", submission.fork));
        let request = json!({
            "source_branch": submission.branch,
            "target_branch": self.repository.branch,
            "target_project_id": submission.upstream,
            "title": submission.title,
            "description": submission.description,
        });
        self.json(self.http.post(address).json(&request)).await
    }
}
