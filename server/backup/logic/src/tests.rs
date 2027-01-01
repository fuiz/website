use std::sync::{Arc, Mutex};

use serde_json::{Value, json};
use wiremock::{
    Mock, MockServer, Respond, ResponseTemplate,
    matchers::{any, bearer_token, body_string_contains, method, path},
};

use bytes::Bytes;
use http::Response;
use server_common::Body;

use super::*;

mod onedrive;

#[derive(Debug, Clone)]
struct Stored {
    id: String,
    /// What is said about it, as Google has it
    about: Value,
    text: String,
}

/// Google Drive, kept in memory.
#[derive(Clone, Default)]
struct FakeDrive {
    files: Arc<Mutex<Vec<Stored>>>,
    /// What a search finds, when that is behind on the files
    found: Arc<Mutex<Option<Vec<Stored>>>>,
}

impl FakeDrive {
    fn put(&self, id: &str, about: Value, text: &str) {
        let (id, text) = (id.to_owned(), text.to_owned());
        self.files.lock().unwrap().push(Stored { id, about, text });
    }

    fn quiz(&self, id: &str, version_id: &str) {
        let properties = json!({"versionId": version_id, "lastEdited": "5"});
        let about = json!({"name": "q", "mimeType": "application/json", "properties": properties});
        self.put(id, about, &format!("\"{id}\""));
    }

    fn ids(&self) -> Vec<String> {
        self.files.lock().unwrap().iter().map(|file| file.id.clone()).collect()
    }

    fn only(&self) -> Stored {
        let [file] = &self.files.lock().unwrap()[..] else {
            panic!("there should be one file")
        };
        file.clone()
    }
}

/// What is said about a file, and what is in it.
fn parts(body: &str) -> (Value, String) {
    let boundary = body.lines().next().unwrap();
    let mut parts = body.split(boundary).skip(1).map(|part| {
        let (_, content) = part.split_once("\r\n\r\n").unwrap();
        content.strip_suffix("\r\n").unwrap()
    });
    let about = serde_json::from_str(parts.next().unwrap()).unwrap();
    (about, parts.next().unwrap().to_owned())
}

impl Respond for FakeDrive {
    fn respond(&self, request: &wiremock::Request) -> ResponseTemplate {
        let asked = |name: &str| {
            request
                .url
                .query_pairs()
                .find(|(key, _)| key == name)
                .map(|(_, value)| value)
        };
        let answer = |body| ResponseTemplate::new(200).set_body_json(body);
        let mut files = self.files.lock().unwrap();
        let method = request.method.as_str();

        if request.url.path().ends_with("/files") {
            if method == "POST" {
                let (about, text) = parts(str::from_utf8(&request.body).unwrap());
                assert_eq!(about["parents"], json!(["appDataFolder"]));
                let id = format!("new{}", files.len());
                files.push(Stored { id, about, text });
                return answer(json!({}));
            }
            let q = asked("q").unwrap();
            let (field, value) = q.split_once(" = ").unwrap();
            let found = self.found.lock().unwrap();
            let all = found.as_ref().unwrap_or(&files).iter();
            let found = all.filter(|file| file.about[field] == *value.trim_matches('\''));
            // One to a page
            let page: usize = asked("pageToken").map_or(0, |token| token.parse().unwrap());
            let mut found = found.skip(page);
            let files = found.next().map(|file| {
                let mut about = file.about.clone();
                about["id"] = json!(file.id);
                about
            });
            let mut body = json!({"files": files.into_iter().collect::<Vec<_>>()});
            if found.next().is_some() {
                body["nextPageToken"] = json!((page + 1).to_string());
            }
            return answer(body);
        }

        let id = request.url.path_segments().unwrap().next_back().unwrap();
        let Some(at) = files.iter().position(|file| file.id == id) else {
            return ResponseTemplate::new(404);
        };
        match method {
            "DELETE" => {
                files.remove(at);
                ResponseTemplate::new(204)
            }
            "PATCH" => {
                let (about, text) = parts(str::from_utf8(&request.body).unwrap());
                files[at].about["properties"] = about["properties"].clone();
                files[at].text = text;
                answer(json!({}))
            }
            _ if asked("alt").is_some() => ResponseTemplate::new(200).set_body_string(&files[at].text),
            _ => match files[at].about.get("properties") {
                Some(properties) => answer(json!({ "properties": properties })),
                None => answer(json!({})),
            },
        }
    }
}

/// The site with a cloud behind it, which lets in only who has the token `good`.
struct Site<Drive> {
    cloud: MockServer,
    drive: Drive,
    backup: Backup,
    place: &'static str,
    /// What the browser sends with everything
    cookies: &'static str,
}

/// What a cloud knows the site by.
fn credentials() -> Credentials {
    let text = str::to_owned;
    Credentials {
        id: text("me"),
        secret: text("secret"),
        redirect_uri: text("https://fuiz.org/back"),
    }
}

/// A cloud that answers from memory.
async fn cloud(drive: impl Respond + 'static) -> MockServer {
    let cloud = MockServer::start().await;
    let good = Mock::given(bearer_token("good"));
    good.respond_with(drive).mount(&cloud).await;
    let rest = Mock::given(any()).respond_with(ResponseTemplate::new(401));
    rest.with_priority(9).mount(&cloud).await;
    cloud
}

impl Site<FakeDrive> {
    async fn new() -> Self {
        let drive = FakeDrive::default();
        let cloud = cloud(drive.clone()).await;
        let mut known = google::cloud(credentials());
        known.api = cloud.uri();
        known.accounts.tokens = format!("{}/token", cloud.uri());
        Self {
            cloud,
            drive,
            backup: Backup {
                google: Some(known),
                onedrive: None,
            },
            place: GOOGLE,
            // As the website wrote it before this was in Rust
            cookies: "a=b; google=%7B%22access_token%22%3A%22good%22%2C%22expires_in%22%3A3599%2C%22scope%22%3A%22x%22%7D",
        }
    }
}

impl<Drive> Site<Drive> {
    async fn ask_with(&self, cookies: &str, method: &str, path: &str, body: &str) -> Response<Bytes> {
        let request = http::Request::builder()
            .method(method)
            .uri(format!("{}/{path}", self.place));
        let request = request.header("cookie", cookies);
        let answer = self
            .backup
            .answer(&request.body(Bytes::copy_from_slice(body.as_bytes())).unwrap())
            .await;
        answer.map(|body| match body {
            Body::Whole(bytes) => bytes,
            Body::Stream(_) => panic!("nothing here is a stream"),
        })
    }

    async fn ask(&self, method: &str, path: &str, body: &str) -> Response<Bytes> {
        self.ask_with(self.cookies, method, path, body).await
    }

    async fn status(&self, method: &str, path: &str, body: &str) -> u16 {
        self.ask(method, path, body).await.status().as_u16()
    }
}

fn header<'a>(response: &'a Response<Bytes>, name: &str) -> &'a str {
    response.headers()[name].to_str().unwrap()
}

fn cookies(response: &Response<Bytes>) -> Vec<&str> {
    let all = response.headers().get_all("set-cookie").iter();
    all.map(|cookie| cookie.to_str().unwrap()).collect()
}

const QUIZ: &str = r#"{"uniqueId":"q","versionId":3,"lastEdited":1700000000000,"config":{"title":"Ä","slides":[]}}"#;

#[tokio::test]
async fn a_quiz_comes_back_as_it_was_sent() {
    let site = Site::new().await;
    assert_eq!(site.status("GET", "fuiz/q", "").await, 404);
    assert_eq!(site.status("POST", "fuiz/q", QUIZ).await, 201);
    assert_eq!(site.status("POST", "fuiz/q", QUIZ).await, 409);

    let stored = site.drive.only();
    assert_eq!(stored.about["name"], "q");
    assert_eq!(stored.about["mimeType"], "application/json");
    assert_eq!(
        stored.about["properties"],
        json!({"versionId": "3", "lastEdited": "1700000000000"})
    );

    let quiz = site.ask("GET", "fuiz/q", "").await;
    assert_eq!(quiz.body(), r#"{"title":"Ä","slides":[]}"#);
    assert_eq!(header(&quiz, "x-version-id"), "3");
    assert_eq!(header(&quiz, "x-last-edited"), "1700000000000");
    assert_eq!(header(&quiz, "content-type"), "application/json");
    assert_eq!(header(&quiz, "cache-control"), "private, no-store");
    assert_eq!(cookies(&quiz), [""; 0]);

    let list = site.ask("GET", "fuiz", "").await;
    assert_eq!(
        list.body(),
        r#"[{"uniqueId":"q","lastEdited":1700000000000,"versionId":3}]"#
    );
}

#[tokio::test]
async fn only_the_version_someone_has_seen_makes_way() {
    let site = Site::new().await;
    assert_eq!(site.status("PUT", "fuiz/q?replaces=3.5", QUIZ).await, 404);
    site.drive.quiz("a", "3");
    assert_eq!(site.status("PUT", "fuiz/q?replaces=2.5", QUIZ).await, 412);
    assert_eq!(site.status("DELETE", "fuiz/q?replaces=2.5", "").await, 412);
    assert_eq!(site.status("PUT", "fuiz/q?replaces=3.5", QUIZ).await, 200);
    assert_eq!(site.drive.only().text, r#"{"title":"Ä","slides":[]}"#);
    // An older version of the website doesn't say which
    assert_eq!(site.status("PUT", "fuiz/q", QUIZ).await, 200);
    assert_eq!(site.status("DELETE", "fuiz/q?replaces=3.1700000000000", "").await, 204);
    assert_eq!(site.status("DELETE", "fuiz/q", "").await, 404);
}

#[tokio::test]
async fn the_newest_of_the_same_name_counts() {
    let site = Site::new().await;
    for (id, version) in [("old", "2"), ("new", "10"), ("other", "9")] {
        site.drive.quiz(id, version);
    }
    let quiz = site.ask("GET", "fuiz/q", "").await;
    assert_eq!(
        (&quiz.body()[..], header(&quiz, "x-version-id")),
        (&b"\"new\""[..], "10")
    );
    // All of them are listed, though they come a page at a time
    let list: Vec<Value> = serde_json::from_slice(site.ask("GET", "fuiz", "").await.body()).unwrap();
    assert_eq!(list.len(), 3);
    assert_eq!(site.status("DELETE", "fuiz/q?replaces=10.5", "").await, 204);
    assert_eq!(site.drive.ids(), [""; 0]);
}

#[tokio::test]
async fn a_search_that_is_behind_does_not_mix_up_versions() {
    let site = Site::new().await;
    site.drive.quiz("a", "3");
    *site.drive.found.lock().unwrap() = Some(vec![site.drive.only()]);
    assert_eq!(
        site.status("PUT", "fuiz/q?replaces=3.5", &QUIZ.replace(":3", ":4"))
            .await,
        200
    );
    let quiz = site.ask("GET", "fuiz/q", "").await;
    assert_eq!(header(&quiz, "x-version-id"), "4");
    assert_eq!(site.status("PUT", "fuiz/q?replaces=3.5", QUIZ).await, 412);
}

#[tokio::test]
async fn a_file_that_says_nothing_about_its_version_is_the_first() {
    let site = Site::new().await;
    site.drive
        .put("bare", json!({"name": "q", "mimeType": "application/json"}), "{}");
    let list = site.ask("GET", "fuiz", "").await;
    assert_eq!(list.body(), r#"[{"uniqueId":"q","lastEdited":0,"versionId":0}]"#);
    assert_eq!(header(&site.ask("GET", "fuiz/q", "").await, "x-version-id"), "0");
    assert_eq!(site.status("PUT", "fuiz/q?replaces=0.0", QUIZ).await, 200);
}

#[tokio::test]
async fn reports_are_kept_apart_from_quizzes() {
    let site = Site::new().await;
    let report = r#"{"uniqueId":"r","versionId":1,"lastEdited":7,"title":"Monday","players":[2]}"#;
    assert_eq!(site.status("POST", "reports/r", report).await, 201);
    assert_eq!(
        site.status("PUT", "reports/r", &report.replace("Monday", "Friday"))
            .await,
        200
    );
    assert_eq!(site.ask("GET", "fuiz", "").await.body(), "[]");
    let list = site.ask("GET", "reports", "").await;
    assert_eq!(list.body(), r#"[{"uniqueId":"r","lastEdited":7,"versionId":1}]"#);
    let report = site.ask("GET", "reports/r", "").await;
    assert_eq!(report.body(), r#"{"players":[2],"title":"Friday"}"#);
    assert_eq!(site.status("DELETE", "reports/r", "").await, 204);
}

#[tokio::test]
async fn a_picture_is_stored_once() {
    let site = Site::new().await;
    assert_eq!(site.status("HEAD", "images/abc", "").await, 404);
    assert_eq!(
        site.status("POST", "images/abc", r#""data:image/png;base64,AA==""#)
            .await,
        201
    );
    assert_eq!(site.status("POST", "images/abc", "\"\"").await, 200);
    assert_eq!(site.status("HEAD", "images/abc", "").await, 200);
    let picture = site.ask("GET", "images/abc", "").await;
    assert_eq!(picture.body(), r#""data:image/png;base64,AA==""#);
    assert_eq!(site.drive.only().about.get("properties"), None);
}

#[tokio::test]
async fn pictures_under_their_old_name_are_found_too() {
    let site = Site::new().await;
    let about = json!({"name": "abc.txt", "mimeType": "text/plain"});
    site.drive.put("old", about, "data:image/png;base64,AA==");
    assert_eq!(site.status("HEAD", "images/abc", "").await, 200);
    let picture = site.ask("GET", "images/abc", "").await;
    assert_eq!(header(&picture, "content-type"), "application/json");
    assert_eq!(
        serde_json::from_slice::<Value>(picture.body()).unwrap(),
        json!({"Image": {"Base64": {"data": "data:image/png;base64,AA==", "alt": ""}}})
    );
    // It isn't sent again either
    assert_eq!(site.status("POST", "images/abc", "\"\"").await, 200);
    assert_eq!(site.drive.ids(), ["old"]);
    assert_eq!(site.status("GET", "reports/abc", "").await, 404);
}

#[tokio::test]
async fn what_makes_no_sense_is_turned_away() {
    let site = Site::new().await;
    for body in ["", "{", "[]", r#"{"versionId":1}"#, r#"{"config":null}"#] {
        assert_eq!(site.status("POST", "fuiz/q", body).await, 400, "{body}");
    }
    for (method, path) in [
        ("GET", "images"),
        ("GET", "else/q"),
        ("PUT", "images/a"),
        ("POST", "fuiz"),
        ("PATCH", "fuiz/q"),
    ] {
        assert_eq!(site.status(method, path, "\"\"").await, 404, "{method} {path}");
    }
    assert_eq!(site.drive.ids(), [""; 0]);
}

const OLD: &str = "google=%7B%22access_token%22%3A%22old%22%2C%22refresh_token%22%3A%22r%22%7D";

/// Google answers this to a request for a new token.
async fn refreshes(site: &Site<FakeDrive>, answer: ResponseTemplate) {
    Mock::given(method("POST"))
        .and(path("/token"))
        .and(body_string_contains(
            "client_id=me&client_secret=secret&grant_type=refresh_token&refresh_token=r",
        ))
        .respond_with(answer)
        .mount(&site.cloud)
        .await;
}

#[tokio::test]
async fn a_login_that_is_too_old_is_renewed() {
    let site = Site::new().await;
    refreshes(
        &site,
        ResponseTemplate::new(200).set_body_json(json!({"access_token": "good"})),
    )
    .await;
    // Also when what it was for comes to nothing
    for (path, status) in [("fuiz", 200), ("fuiz/q", 404)] {
        let answer = site.ask_with(OLD, "GET", path, "").await;
        assert_eq!(answer.status(), status);
        let [cookie] = cookies(&answer)[..] else { panic!() };
        assert!(
            cookie.ends_with("; HttpOnly; SameSite=Strict; Secure; Path=/; Max-Age=31536000"),
            "{cookie}"
        );
        // It works from then on
        let kept = cookie.split(';').next().unwrap();
        let again = site.ask_with(kept, "GET", "fuiz", "").await;
        assert_eq!((again.status().as_u16(), cookies(&again)), (200, Vec::new()));
    }
}

#[tokio::test]
async fn being_logged_out_is_told_apart_from_google_not_answering() {
    for (google, status) in [(400, 401), (429, 502), (503, 502)] {
        let site = Site::new().await;
        refreshes(&site, ResponseTemplate::new(google)).await;
        assert_eq!(site.ask_with(OLD, "GET", "fuiz", "").await.status(), status, "{google}");
    }
    let site = Site::new().await;
    for cookies in [
        "",
        "google=",
        "google=nonsense",
        "google=%7B%22access_token%22%3A%22old%22%7D",
    ] {
        assert_eq!(
            site.ask_with(cookies, "GET", "fuiz", "").await.status(),
            401,
            "{cookies}"
        );
    }
}

#[tokio::test]
async fn without_an_account_at_google_there_is_no_backup() {
    let mut site = Site::new().await;
    let incomplete = Credentials {
        id: "me".to_owned(),
        ..Credentials::default()
    };
    // One may be there without the other
    site.backup = Backup::new(incomplete, credentials());
    let status = site.ask_with("", "GET", "status", "").await;
    assert_eq!(status.body(), r#"{"authenticated":false,"available":false}"#);
    assert_eq!(site.status("GET", "login", "").await, 404);
    assert_eq!(site.status("GET", "fuiz", "").await, 404);
    site.place = ONEDRIVE;
    let status = site.ask_with("", "GET", "status", "").await;
    assert_eq!(status.body(), r#"{"authenticated":false,"available":true}"#);
}
