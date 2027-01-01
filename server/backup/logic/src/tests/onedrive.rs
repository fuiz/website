use wiremock::matchers::path_regex;

use super::*;

#[derive(Debug, Clone)]
struct Stored {
    id: String,
    folder: String,
    name: String,
    text: String,
    /// Goes up with everything that happens to it
    changes: u32,
}

impl Stored {
    fn tag(&self) -> String {
        format!("\"{},{}\"", self.id, self.changes)
    }

    fn about(&self, address: &str) -> Value {
        json!({
            "id": self.id,
            "name": self.name,
            "eTag": self.tag(),
            "@microsoft.graph.downloadUrl": format!("{address}/download/{}", self.id),
        })
    }
}

/// OneDrive, kept in memory.
#[derive(Clone, Default)]
struct FakeDrive {
    files: Arc<Mutex<Vec<Stored>>>,
    /// Whether new names don't come through
    names_fail: Arc<Mutex<bool>>,
    /// Whether this site's folder is there. Nothing can be put in it before it was asked about.
    has_folder: Arc<Mutex<bool>>,
}

impl FakeDrive {
    fn put(&self, folder: &str, name: &str, text: &str) {
        let mut files = self.files.lock().unwrap();
        let id = format!("id{}", files.len());
        files.push(Stored {
            id,
            folder: folder.to_owned(),
            name: name.to_owned(),
            text: text.to_owned(),
            changes: 0,
        });
    }

    fn files(&self) -> Vec<(String, String)> {
        let files = self.files.lock().unwrap();
        files
            .iter()
            .map(|file| (format!("{}/{}", file.folder, file.name), file.text.clone()))
            .collect()
    }

    fn names(&self) -> Vec<String> {
        self.files().into_iter().map(|(name, _)| name).collect()
    }
}

impl Respond for FakeDrive {
    fn respond(&self, request: &wiremock::Request) -> ResponseTemplate {
        let address = format!("http://{}", request.headers["host"].to_str().unwrap());
        let path = percent_decode_str(request.url.path()).decode_utf8().unwrap();
        let body = str::from_utf8(&request.body).unwrap();
        let method = request.method.as_str();
        let answer = |body| ResponseTemplate::new(200).set_body_json(body);
        let gone = ResponseTemplate::new(404);

        if path == "/special/approot" {
            *self.has_folder.lock().unwrap() = true;
            // As the real one did the first time
            return ResponseTemplate::new(503);
        }
        if let Some(path) = path.strip_prefix("/special/approot:/") {
            if let Some(folder) = path.strip_suffix(":/children") {
                let files = self.files.lock().unwrap();
                let files: Vec<_> = files.iter().filter(|file| file.folder == folder).collect();
                // One to a page
                let page: usize = request.url.query().map_or(0, |page| page.parse().unwrap());
                let Some(file) = files.get(page) else { return gone };
                let mut list = json!({"value": [file.about(&address)]});
                if page + 1 < files.len() {
                    list["@odata.nextLink"] = json!(format!("{address}{}?{}", request.url.path(), page + 1));
                }
                return answer(list);
            }
            let (folder, name) = path.split_once('/').unwrap();
            let name = name.strip_suffix(":/content").unwrap_or(name);
            let files = self.files.lock().unwrap();
            let there = files.iter().find(|file| (&*file.folder, &*file.name) == (folder, name));
            if method == "GET" {
                return there.map_or(gone, |file| answer(file.about(&address)));
            }
            assert_eq!(
                (method, request.url.query()),
                ("PUT", Some("%40microsoft.graph.conflictBehavior=fail"))
            );
            if !*self.has_folder.lock().unwrap() {
                return gone;
            }
            if there.is_some() {
                return ResponseTemplate::new(409);
            }
            drop(files);
            self.put(folder, name, body);
            let about = self.files.lock().unwrap().last().unwrap().about(&address);
            return ResponseTemplate::new(201).set_body_json(about);
        }

        let mut files = self.files.lock().unwrap();
        let id = path.strip_prefix("/items/").unwrap().trim_end_matches("/content");
        let Some(at) = files.iter().position(|file| file.id == id) else {
            return gone;
        };
        let tag = request.headers.get("if-match").map(|tag| tag.to_str().unwrap());
        if tag.is_some_and(|tag| tag != files[at].tag()) {
            return ResponseTemplate::new(412);
        }
        match method {
            "DELETE" => {
                files.remove(at);
                return ResponseTemplate::new(204);
            }
            "PUT" => body.clone_into(&mut files[at].text),
            _ if *self.names_fail.lock().unwrap() => return ResponseTemplate::new(503),
            _ => {
                let about: Value = serde_json::from_str(body).unwrap();
                about["name"].as_str().unwrap().clone_into(&mut files[at].name);
            }
        }
        files[at].changes += 1;
        answer(files[at].about(&address))
    }
}

async fn site() -> Site<FakeDrive> {
    let drive = FakeDrive::default();
    let cloud = cloud(drive.clone()).await;
    let files = drive.files.clone();
    Mock::given(path_regex("^/download/"))
        .respond_with(move |request: &wiremock::Request| {
            // It lets anyone in, and may turn away a login
            assert!(!request.headers.contains_key("authorization"));
            let files = files.lock().unwrap();
            let file = files
                .iter()
                .find(|file| request.url.path().ends_with(&file.id))
                .unwrap();
            ResponseTemplate::new(200).set_body_string(&file.text)
        })
        .with_priority(1)
        .mount(&cloud)
        .await;
    let mut known = crate::onedrive::cloud(credentials());
    known.api = cloud.uri();
    Site {
        cloud,
        drive,
        backup: Backup {
            google: None,
            onedrive: Some(known),
        },
        place: ONEDRIVE,
        cookies: r#"onedrive={"access_token":"good"}"#,
    }
}

const SAVED: &str = r#"{"versionId":3,"lastEdited":1700000000000,"content":{"title":"Ä","slides":[]}}"#;

#[tokio::test]
async fn a_quiz_comes_back_as_it_was_sent() {
    let site = site().await;
    assert_eq!(site.ask("GET", "fuiz", "").await.body(), "[]");
    assert_eq!(site.status("GET", "fuiz/q", "").await, 404);
    assert_eq!(site.status("POST", "fuiz/q", QUIZ).await, 201);
    assert_eq!(site.status("POST", "fuiz/q", QUIZ).await, 409);
    let file = ("quizzes/q_3_1700000000000.json".to_owned(), SAVED.to_owned());
    assert_eq!(site.drive.files(), [file]);

    let quiz = site.ask("GET", "fuiz/q", "").await;
    assert_eq!(quiz.body(), r#"{"title":"Ä","slides":[]}"#);
    assert_eq!(header(&quiz, "x-version-id"), "3");
    assert_eq!(header(&quiz, "x-last-edited"), "1700000000000");
    let list = site.ask("GET", "fuiz", "").await;
    assert_eq!(
        list.body(),
        r#"[{"uniqueId":"q","lastEdited":1700000000000,"versionId":3}]"#
    );
}

#[tokio::test]
async fn only_the_version_someone_has_seen_makes_way() {
    let site = site().await;
    let newer = QUIZ.replace(":3", ":4");
    assert_eq!(site.status("PUT", "fuiz/q?replaces=3.1700000000000", &newer).await, 404);
    site.drive.put("quizzes", "q_3_1700000000000.json", SAVED);
    assert_eq!(site.status("PUT", "fuiz/q?replaces=2.5", &newer).await, 412);
    assert_eq!(site.status("DELETE", "fuiz/q?replaces=2.5", "").await, 412);
    assert_eq!(site.status("PUT", "fuiz/q?replaces=3.1700000000000", &newer).await, 200);
    assert_eq!(site.drive.names(), ["quizzes/q_4_1700000000000.json"]);
    assert_eq!(site.status("DELETE", "fuiz/q?replaces=4.1700000000000", "").await, 204);
    assert_eq!(site.status("DELETE", "fuiz/q", "").await, 404);
}

#[tokio::test]
async fn a_name_that_did_not_come_through_is_made_up_for() {
    let site = site().await;
    let newer = QUIZ.replace(":3", ":4");
    site.drive.put("quizzes", "q_3_1700000000000.json", SAVED);
    *site.drive.names_fail.lock().unwrap() = true;
    assert_eq!(site.status("PUT", "fuiz/q?replaces=3.1700000000000", &newer).await, 502);
    *site.drive.names_fail.lock().unwrap() = false;
    assert_eq!(site.drive.names(), ["quizzes/q_3_1700000000000.json"]);

    // Others get what is in it, and can't replace what they haven't seen
    assert_eq!(header(&site.ask("GET", "fuiz/q", "").await, "x-version-id"), "4");
    let other = QUIZ.replace(":3", ":5");
    assert_eq!(site.status("PUT", "fuiz/q?replaces=3.1700000000000", &other).await, 412);
    // Whoever sent it tries again
    assert_eq!(site.status("PUT", "fuiz/q?replaces=3.1700000000000", &newer).await, 200);
    assert_eq!(site.drive.names(), ["quizzes/q_4_1700000000000.json"]);
}

#[tokio::test]
async fn the_newest_of_the_same_quiz_counts_and_other_files_do_not() {
    let site = site().await;
    for name in [
        "q_2_5.json",
        "q_10_5.json",
        "q_9_5.json",
        "notes.txt",
        "my_best_quiz.json",
        "qq_11_5.json",
    ] {
        let version = name.split('_').nth(1).unwrap_or_default();
        site.drive.put(
            "quizzes",
            name,
            &format!(r#"{{"versionId":{version},"lastEdited":5,"content":"{name}"}}"#),
        );
    }
    assert_eq!(site.ask("GET", "fuiz/q", "").await.body(), r#""q_10_5.json""#);
    let list: Vec<Value> = serde_json::from_slice(site.ask("GET", "fuiz", "").await.body()).unwrap();
    assert_eq!(list.len(), 4);
    assert_eq!(site.status("DELETE", "fuiz/q?replaces=10.5", "").await, 204);
    assert_eq!(
        site.drive.names(),
        ["quizzes/notes.txt", "quizzes/my_best_quiz.json", "quizzes/qq_11_5.json"]
    );
}

#[tokio::test]
async fn a_file_that_someone_changed_themselves_is_refused() {
    let site = site().await;
    site.drive.put("quizzes", "q_3_5.json", "hello");
    assert_eq!(site.status("GET", "fuiz/q", "").await, 502);
    assert_eq!(site.status("PUT", "fuiz/q?replaces=3.5", QUIZ).await, 502);
    assert_eq!(site.drive.files()[0].1, "hello");
}

#[tokio::test]
async fn reports_and_pictures_have_their_own_folders() {
    let site = site().await;
    let report = r#"{"uniqueId":"r","versionId":1,"lastEdited":7,"title":"Monday","players":[2]}"#;
    assert_eq!(site.status("POST", "reports/r", report).await, 201);
    let renamed = report.replace("Monday", "Friday").replace(":1,", ":2,");
    assert_eq!(site.status("PUT", "reports/r", &renamed).await, 200);
    let read = site.ask("GET", "reports/r", "").await;
    assert_eq!(read.body(), r#"{"players":[2],"title":"Friday"}"#);

    assert_eq!(site.status("HEAD", "images/abc", "").await, 404);
    assert_eq!(site.status("POST", "images/abc", r#"{"a":1}"#).await, 201);
    assert_eq!(site.status("POST", "images/abc", "{}").await, 200);
    assert_eq!(site.status("HEAD", "images/abc", "").await, 200);
    assert_eq!(site.ask("GET", "images/abc", "").await.body(), r#"{"a":1}"#);
    // No way out of the folder
    assert_eq!(site.status("POST", "images/..%2Fquizzes%2Fq_1_1", "{}").await, 201);
    assert_eq!(
        site.drive.names(),
        [
            "reports/r_2_7.json",
            "pictures/abc.json",
            "pictures/../quizzes/q_1_1.json"
        ]
    );
    assert_eq!(site.ask("GET", "fuiz", "").await.body(), "[]");
}
