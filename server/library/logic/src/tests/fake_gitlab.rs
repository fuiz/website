use std::{
    collections::{BTreeMap, HashMap},
    sync::{Arc, Mutex, MutexGuard},
};

use percent_encoding::percent_decode_str;
use serde_json::{Value, json};
use wiremock::{Mock, MockServer, Request, Respond, ResponseTemplate, matchers::any};

/// What is on it.
#[derive(Default)]
pub struct Repo {
    /// The directories in each directory, with their hashes
    pub trees: HashMap<String, Vec<(String, String)>>,
    pub files: BTreeMap<String, String>,
    /// Those that were different at a certain commit, by that and their paths
    pub at: HashMap<(String, String), String>,
    /// The files that were read one by one
    pub reads: Vec<String>,
    /// How often several were read at once
    pub batches: usize,
    /// Says no to that
    pub no_batches: bool,
    /// Says that there were too many requests
    pub too_many: bool,
    /// What is different between the commits that are compared
    pub changed: Vec<String>,
    /// Whether whoever asks has a copy of the library
    pub has_fork: bool,
    pub branches: Vec<String>,
    pub commits: Vec<Value>,
    pub requests: Vec<Value>,
}

pub struct FakeGitLab {
    server: MockServer,
    repo: Arc<Mutex<Repo>>,
}

struct Answers(Arc<Mutex<Repo>>);

impl FakeGitLab {
    pub async fn start() -> Self {
        let repo = Arc::new(Mutex::new(Repo::default()));
        let server = MockServer::start().await;
        Mock::given(any())
            .respond_with(Answers(repo.clone()))
            .mount(&server)
            .await;
        Self { server, repo }
    }

    pub fn site(&self) -> String {
        self.server.uri()
    }

    pub fn repo(&self) -> MutexGuard<'_, Repo> {
        self.repo.lock().unwrap()
    }
}

const DATE: &str = "2026-01-05T12:00:00.000+02:00";

impl Respond for Answers {
    #[allow(clippy::too_many_lines, reason = "it is a list of what can be asked")]
    fn respond(&self, request: &Request) -> ResponseTemplate {
        let answer = |body| ResponseTemplate::new(200).set_body_json(body);
        let refuse = |status, why: &str| ResponseTemplate::new(status).set_body_json(json!({ "message": why }));
        let mut repo = self.0.lock().unwrap();
        if repo.too_many {
            return ResponseTemplate::new(429).insert_header("retry-after", "42");
        }
        let query: HashMap<String, String> = request.url.query_pairs().into_owned().collect();
        let asked = |name: &str| query.get(name).cloned().unwrap_or_default();
        let sent: Value = serde_json::from_slice(&request.body).unwrap_or_default();
        let token = request
            .headers
            .get("authorization")
            .map(|value| value.to_str().unwrap());

        let path = request.url.path().to_owned();
        let path = path.strip_prefix("/api/v4/").unwrap_or(&path);
        let path = path.strip_prefix("projects/fuiz%2Flibrary/repository/").unwrap_or(path);
        if let Some(file) = path.strip_prefix("files/") {
            let file = file.strip_suffix("/raw").unwrap();
            let file = percent_decode_str(file).decode_utf8().unwrap().into_owned();
            repo.reads.push(file.clone());
            let there = repo
                .at
                .get(&(asked("ref"), file.clone()))
                .or_else(|| repo.files.get(&file));
            return there.map_or_else(
                || refuse(404, "404 File Not Found"),
                |text| ResponseTemplate::new(200).set_body_string(text),
            );
        }
        match (request.method.as_str(), path) {
            ("POST", "/oauth/token") => answer(json!({"access_token": "someone", "token_type": "Bearer"})),
            ("GET", "user") if token == Some("Bearer someone") => answer(json!({"name": "", "username": "someone"})),
            ("GET", "commits/main") => answer(json!({"id": "head", "committed_date": DATE})),
            ("GET", "commits") => answer(json!([
                {"id": "newest", "committed_date": DATE},
                {"id": "oldest", "committed_date": "2025-12-01T00:00:00.000Z"},
            ])),
            ("GET", "compare") => {
                let changed = repo.changed.iter();
                let changed = changed.map(|path| json!({"old_path": path, "new_path": path}));
                answer(json!({"diffs": changed.collect::<Vec<_>>()}))
            }
            ("GET", "tree") => {
                let page: usize = asked("page").parse().unwrap();
                let all = repo.trees.get(&asked("path")).cloned().unwrap_or_default();
                let page = all.into_iter().skip((page - 1) * 100).take(100);
                let page = page.map(|(path, id)| {
                    let kind = if path.contains(".md") { "blob" } else { "tree" };
                    json!({"id": id, "path": path, "type": kind})
                });
                answer(page.collect())
            }
            ("POST", "/api/graphql") if repo.no_batches => answer(json!({"errors": [{"message": "too complex"}]})),
            ("POST", "/api/graphql") => {
                repo.batches += 1;
                let paths = sent["variables"]["paths"].as_array().unwrap().iter();
                let nodes = paths.filter_map(|path| {
                    let text = repo.files.get(path.as_str().unwrap())?;
                    Some(json!({"path": path, "rawSize": text.len().to_string(), "rawTextBlob": text}))
                });
                let blobs = json!({"nodes": nodes.collect::<Vec<_>>()});
                answer(json!({"data": {"project": {"repository": {"blobs": blobs}}}}))
            }

            ("GET", "projects/fuiz%2Flibrary") => answer(json!({"id": 1})),
            ("GET", "projects/1/forks") if repo.has_fork => answer(json!([{"id": 2, "import_status": "finished"}])),
            ("GET", "projects/1/forks") => answer(json!([])),
            ("POST", "projects/1/fork") => {
                repo.has_fork = true;
                answer(json!({"id": 2, "import_status": "scheduled"}))
            }
            ("GET", "projects/2") => answer(json!({"id": 2, "import_status": "finished"})),
            ("POST", "projects/2/repository/branches") => {
                let branch = sent["branch"].as_str().unwrap().to_owned();
                if repo.branches.contains(&branch) {
                    return refuse(400, "Branch already exists");
                }
                repo.branches.push(branch);
                answer(json!({}))
            }
            ("POST", "projects/2/repository/commits") => {
                if repo.commits.iter().any(|commit| commit["branch"] == sent["branch"]) {
                    return refuse(400, "A file with this name already exists");
                }
                repo.commits.push(sent);
                answer(json!({}))
            }
            ("POST", "projects/2/merge_requests") => {
                if !repo.requests.is_empty() {
                    return refuse(
                        409,
                        "Another open merge request already exists for this source branch: !7",
                    );
                }
                repo.requests.push(sent);
                answer(json!({"title": "", "web_url": "https://gitlab.com/fuiz/library/-/merge_requests/7"}))
            }
            ("GET", "projects/fuiz%2Flibrary/merge_requests") if token == Some("Bearer someone") => {
                let open = repo.requests.iter().map(|request| {
                    let title = &request["title"];
                    json!({"title": title, "web_url": "https://gitlab.com/fuiz/library/-/merge_requests/7"})
                });
                answer(open.collect())
            }
            _ => refuse(404, "404 Not Found"),
        }
    }
}
