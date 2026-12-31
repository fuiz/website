//! What a computer of one's own does for the library: its rows, its notes and what waits to be
//! done are in SQLite, and the rest is in files.

use std::{
    io::{self, ErrorKind},
    path::{Path, PathBuf},
    sync::Arc,
    time::{Duration, SystemTime},
};

use ::library::{Broken, Error, Host, SCHEMA, Statement, Task, Value};
use actix_web::web;
use bytes::Bytes;
use futures_util::future::LocalBoxFuture;
use parking_lot::Mutex;
use rusqlite::{Connection, OptionalExtension, params, params_from_iter, types::ValueRef};
use serde::{Deserialize, de::DeserializeOwned};
use serde_json::json;
use server_common::Body;
use tokio::sync::Notify;

/// How long to wait for another program that writes to the same database, as an import does.
const PATIENCE: Duration = Duration::from_secs(5);

/// How often to look for something to do, as what failed is tried again after a while.
const LOOK: Duration = Duration::from_secs(30);

/// What failed this often is given up on.
const TRIES: u32 = 8;

/// How long the language model has to think.
const THINKS: Duration = Duration::from_secs(60);

/// What the library itself doesn't need to know of.
const OWN_TABLES: &str = "
    CREATE TABLE IF NOT EXISTS notes (name TEXT PRIMARY KEY, text TEXT NOT NULL, until INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS tasks (
        id INTEGER PRIMARY KEY, task TEXT NOT NULL, tried INTEGER NOT NULL DEFAULT 0, due INTEGER NOT NULL DEFAULT 0
    );
";

/// A language model that is asked the way OpenAI's are.
#[derive(Clone)]
pub struct Model {
    address: String,
    key: String,
    name: String,
    http: reqwest::Client,
}

impl Model {
    /// The one at this address, if any.
    pub fn new(address: String, key: String, name: String) -> Option<Self> {
        let name = if name.is_empty() {
            "gpt-4o-mini".to_owned()
        } else {
            name
        };
        (!address.is_empty()).then(|| Self {
            address,
            key,
            name,
            http: reqwest::Client::new(),
        })
    }

    async fn ask(&self, instructions: &str, about: &str) -> reqwest::Result<Option<String>> {
        #[derive(Deserialize)]
        struct Answer {
            choices: Vec<Choice>,
        }
        #[derive(Deserialize)]
        struct Choice {
            message: Message,
        }
        #[derive(Deserialize)]
        struct Message {
            content: Option<String>,
        }

        let request = self.http.post(format!("{}/chat/completions", self.address));
        let request = if self.key.is_empty() {
            request
        } else {
            request.bearer_auth(&self.key)
        };
        let question = json!({
            "model": self.name,
            "messages": [{"role": "system", "content": instructions}, {"role": "user", "content": about}],
            "response_format": {"type": "json_object"},
        });
        let answer = request.json(&question).timeout(THINKS).send().await?;
        let answer: Answer = answer.error_for_status()?.json().await?;
        Ok(answer
            .choices
            .into_iter()
            .next()
            .and_then(|choice| choice.message.content))
    }
}

/// See the top.
#[derive(Clone)]
pub struct Computer {
    database: Arc<Mutex<Connection>>,
    files: Arc<PathBuf>,
    model: Option<Model>,
    /// Says that there is something to do
    bell: Arc<Notify>,
}

fn now() -> i64 {
    let since = SystemTime::now().duration_since(SystemTime::UNIX_EPOCH);
    since.unwrap_or_default().as_secs().try_into().unwrap_or(i64::MAX)
}

fn values(values: Vec<Value>) -> impl Iterator<Item = rusqlite::types::Value> {
    values.into_iter().map(|value| match value {
        Value::Null => rusqlite::types::Value::Null,
        Value::Text(text) => text.into(),
        Value::Number(number) => number.into(),
    })
}

fn query<T: DeserializeOwned>(connection: &Connection, statement: Statement) -> Result<Vec<T>, Broken> {
    let mut prepared = connection.prepare_cached(&statement.sql).map_err(Broken::new)?;
    let names: Vec<String> = prepared.column_names().into_iter().map(str::to_owned).collect();
    let rows = prepared.query(params_from_iter(values(statement.values)));
    let mut rows = rows.map_err(Broken::new)?;
    let mut found = Vec::new();
    while let Some(row) = rows.next().map_err(Broken::new)? {
        let mut object = serde_json::Map::new();
        for (i, name) in names.iter().enumerate() {
            let value = match row.get_ref(i).map_err(Broken::new)? {
                ValueRef::Null | ValueRef::Blob(_) => serde_json::Value::Null,
                ValueRef::Integer(number) => number.into(),
                ValueRef::Real(number) => number.into(),
                ValueRef::Text(text) => String::from_utf8_lossy(text).into(),
            };
            object.insert(name.clone(), value);
        }
        found.push(serde_json::from_value(object.into()).map_err(Broken::new)?);
    }
    Ok(found)
}

fn change(connection: &mut Connection, statements: Vec<Statement>) -> rusqlite::Result<()> {
    let transaction = connection.transaction()?;
    for Statement { sql, values: given } in statements {
        transaction
            .prepare_cached(&sql)?
            .execute(params_from_iter(values(given)))?;
    }
    transaction.commit()
}

/// No file is nothing that went wrong.
fn unless_missing<T>(result: io::Result<T>) -> Result<Option<T>, Broken> {
    match result {
        Ok(done) => Ok(Some(done)),
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(None),
        Err(error) => Err(Broken::new(error)),
    }
}

impl Computer {
    /// Opens the database, and makes it when there is none.
    pub fn new(database: &Path, files: PathBuf, model: Option<Model>) -> Result<Self, Box<dyn std::error::Error>> {
        if let Some(dir) = database.parent() {
            std::fs::create_dir_all(dir)?;
        }
        let connection = Connection::open(database)?;
        connection.busy_timeout(PATIENCE)?;
        connection.pragma_update(None, "journal_mode", "WAL")?;
        connection.execute_batch(SCHEMA)?;
        connection.execute_batch(OWN_TABLES)?;
        Ok(Self {
            database: Arc::new(Mutex::new(connection)),
            files: Arc::new(files),
            model,
            bell: Arc::default(),
        })
    }

    /// Does something with the database. That is elsewhere, as a search can take long enough for a
    /// game to notice.
    async fn database<T: Send + 'static>(
        &self,
        what: impl FnOnce(&mut Connection) -> T + Send + 'static,
    ) -> Result<T, Broken> {
        let connection = self.database.clone();
        web::block(move || what(&mut connection.lock()))
            .await
            .map_err(Broken::new)
    }

    /// Where a file is. Those with JSON in them have no directory in their names.
    fn place(&self, name: &str) -> PathBuf {
        if name.contains('/') {
            self.files.join("binary").join(name)
        } else {
            self.files.join(format!("{name}.json"))
        }
    }

    /// Does what waits to be done, one after the other, without end.
    pub async fn work(&self, run: impl AsyncFn(Task) -> Result<(), Error>) {
        loop {
            while let Some((id, tried, task)) = self.due().await {
                self.finish(id, tried + 1, run(task).await.err()).await;
            }
            // Whichever is first
            let _ = actix_web::rt::time::timeout(LOOK, self.bell.notified()).await;
        }
    }

    /// The next task, with how often it was tried.
    async fn due(&self) -> Option<(i64, u32, Task)> {
        let next = self.database(|database| {
            let sql = "SELECT id, tried, task FROM tasks WHERE due <= ? AND tried < ? ORDER BY id LIMIT 1";
            let next = database.query_row(sql, params![now(), TRIES], |row| {
                Ok((row.get(0)?, row.get(1)?, row.get::<_, String>(2)?))
            });
            next.optional()
        });
        let next = match next.await {
            Ok(Ok(next)) => next,
            Ok(Err(error)) => {
                log::error!("What there is to do for the library couldn't be read: {error}");
                None
            }
            Err(_) => None,
        };
        let (id, tried, task) = next?;
        Some((id, tried, serde_json::from_str(&task).ok()?))
    }

    async fn finish(&self, id: i64, tried: u32, error: Option<Error>) {
        let done = self.database(move |database| match error {
            None => database.execute("DELETE FROM tasks WHERE id = ?", [id]),
            Some(error) => {
                log::error!("Something for the library failed: {error}");
                let due = now().saturating_add_unsigned(error.wait().as_secs());
                // GitLab being busy says nothing about the task
                let tried = if error.is_too_many() { tried - 1 } else { tried };
                database.execute(
                    "UPDATE tasks SET tried = ?, due = ? WHERE id = ?",
                    params![tried, due, id],
                )
            }
        });
        if let Ok(Err(error)) = done.await {
            log::error!("What was done for the library couldn't be written down: {error}");
            // It would be tried over and over again right away
            actix_web::rt::time::sleep(LOOK).await;
        }
    }
}

impl Host for Computer {
    async fn rows<T: DeserializeOwned + Send + 'static>(&self, statement: Statement) -> Result<Vec<T>, Broken> {
        self.database(|database| query(database, statement)).await?
    }

    async fn run(&self, statements: Vec<Statement>) -> Result<(), Broken> {
        let changed = self.database(|database| change(database, statements)).await?;
        changed.map_err(Broken::new)
    }

    async fn file(&self, name: &str) -> Result<Option<Body>, Broken> {
        let file = unless_missing(tokio::fs::read(self.place(name)).await)?;
        Ok(file.map(Body::from))
    }

    async fn store(&self, name: &str, bytes: Bytes, _: &'static str) -> Result<(), Broken> {
        let place = self.place(name);
        if let Some(dir) = place.parent() {
            tokio::fs::create_dir_all(dir).await.map_err(Broken::new)?;
        }
        tokio::fs::write(place, bytes).await.map_err(Broken::new)
    }

    async fn files(&self, start: &str) -> Result<Vec<String>, Broken> {
        let (dir, start) = start.rsplit_once('/').unwrap_or(("", start));
        let place = self.files.join("binary").join(dir);
        let Some(mut entries) = unless_missing(tokio::fs::read_dir(place).await)? else {
            return Ok(Vec::new());
        };
        let mut names = Vec::new();
        while let Some(entry) = entries.next_entry().await.map_err(Broken::new)? {
            let name = entry.file_name().to_string_lossy().into_owned();
            if name.starts_with(start) {
                names.push(format!("{dir}/{name}"));
            }
        }
        Ok(names)
    }

    async fn remove(&self, name: &str) -> Result<(), Broken> {
        unless_missing(tokio::fs::remove_file(self.place(name)).await)?;
        Ok(())
    }

    async fn note(&self, name: &str) -> Result<Option<String>, Broken> {
        let name = name.to_owned();
        let note = self.database(move |database| {
            let sql = "SELECT text FROM notes WHERE name = ? AND until > ?";
            let note = database.query_row(sql, params![name, now()], |row| row.get(0));
            note.optional()
        });
        note.await?.map_err(Broken::new)
    }

    async fn keep_note(&self, name: &str, text: String, seconds: u64) -> Result<(), Broken> {
        let name = name.to_owned();
        let until = now().saturating_add_unsigned(seconds);
        let kept = self.database(move |database| {
            database.execute("DELETE FROM notes WHERE until <= ?", [now()])?;
            let sql = "INSERT OR REPLACE INTO notes (name, text, until) VALUES (?, ?, ?)";
            database.execute(sql, params![name, text, until])
        });
        kept.await?.map_err(Broken::new)?;
        Ok(())
    }

    async fn later(&self, tasks: Vec<Task>) -> Result<(), Broken> {
        let tasks: Result<Vec<_>, _> = tasks.iter().map(serde_json::to_string).collect();
        let tasks = tasks.map_err(Broken::new)?;
        let kept = self.database(|database| {
            let transaction = database.transaction()?;
            for task in tasks {
                transaction.execute("INSERT INTO tasks (task) VALUES (?)", [task])?;
            }
            transaction.commit()
        });
        kept.await?.map_err(Broken::new)?;
        self.bell.notify_one();
        Ok(())
    }

    fn spawn(&self, work: LocalBoxFuture<'static, ()>) {
        actix_web::rt::spawn(work);
    }

    async fn wait(&self, time: Duration) {
        actix_web::rt::time::sleep(time).await;
    }

    async fn think(&self, instructions: &str, about: &str) -> Option<String> {
        let answer = self.model.as_ref()?.ask(instructions, about).await;
        answer.unwrap_or_else(|error| {
            log::error!("The language model couldn't be asked: {error}");
            None
        })
    }

    async fn thumbnail(&self, picture: Bytes) -> Option<Bytes> {
        let small = web::block(move || corkboard::generate_thumbnail(&picture)).await;
        match small.ok()? {
            Ok(small) => Some(small.bytes.into()),
            Err(error) => {
                log::warn!("A picture couldn't be made smaller: {error}");
                None
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use std::cell::{Cell, RefCell};

    use ::library::QuizTask;

    use super::*;

    fn computer(name: &str) -> (PathBuf, Computer) {
        let dir = std::env::temp_dir().join(format!("library-{name}-{}", std::process::id()));
        let computer = Computer::new(&dir.join("fuiz.db"), dir.join("storage"), None).unwrap();
        (dir, computer)
    }

    #[actix_web::test]
    async fn files_are_found_again() {
        let (dir, computer) = computer("files");
        let read = async |name: &str| match computer.file(name).await.unwrap() {
            Some(file) => Some(file.whole().await.unwrap()),
            None => None,
        };
        for name in ["one", "library/one/a.webp", "library/one/b.webp", "library/two/a.webp"] {
            assert_eq!(read(name).await, None);
            computer.store(name, Bytes::from(name.to_owned()), "").await.unwrap();
            assert_eq!(read(name).await.unwrap(), name);
        }
        assert!(dir.join("storage/one.json").exists() && dir.join("storage/binary/library/one/a.webp").exists());
        let mut files = computer.files("library/one/").await.unwrap();
        files.sort();
        assert_eq!(files, ["library/one/a.webp", "library/one/b.webp"]);
        assert_eq!(
            computer.files("library/three/").await.unwrap(),
            [] as [std::string::String; 0]
        );
        for _ in 0..2 {
            computer.remove("library/one/a.webp").await.unwrap();
        }
        assert_eq!(read("library/one/a.webp").await, None);
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[actix_web::test]
    async fn notes_are_kept_until_they_are_out_of_date() {
        let (dir, computer) = computer("notes");
        computer.keep_note("a", "old".to_owned(), 60).await.unwrap();
        computer.keep_note("a", "new".to_owned(), 60).await.unwrap();
        computer.keep_note("b", "gone".to_owned(), 0).await.unwrap();
        assert_eq!(computer.note("a").await.unwrap().as_deref(), Some("new"));
        assert_eq!(computer.note("b").await.unwrap(), None);
        // Also after a restart
        let (_, computer) = self::computer("notes");
        assert_eq!(computer.note("a").await.unwrap().as_deref(), Some("new"));
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[actix_web::test]
    async fn everything_is_done_or_all_of_it_is_not() {
        #[derive(Debug, PartialEq, Deserialize)]
        struct Row {
            id: String,
            path: Option<String>,
            slides_count: u32,
        }

        let (dir, computer) = computer("rows");
        let statement = |sql: &str| Statement {
            sql: sql.to_owned(),
            values: vec!["a".into(), Value::Null, 7.into()],
        };
        let add = "INSERT INTO fuizzes (id, storage_id, title, author, language, path, slides_count) \
            VALUES (?1, ?1, ?1, ?1, ?1, ?2, ?3)";
        assert!(computer.run(vec![statement(add), statement(add)]).await.is_err());
        let all = || Statement {
            sql: "SELECT * FROM fuizzes".to_owned(),
            values: Vec::new(),
        };
        assert_eq!(computer.rows::<Row>(all()).await.unwrap(), []);
        computer.run(vec![statement(add)]).await.unwrap();
        let expected = Row {
            id: "a".to_owned(),
            path: None,
            slides_count: 7,
        };
        assert_eq!(computer.rows::<Row>(all()).await.unwrap(), [expected]);
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[actix_web::test]
    async fn what_fails_is_tried_again_later() {
        let (dir, computer) = computer("tasks");
        let task = |path: &str| {
            Task::Quiz(QuizTask {
                path: path.to_owned(),
                ..QuizTask::default()
            })
        };
        computer.later(vec![task("bad"), task("good")]).await.unwrap();
        let tried = RefCell::new(Vec::new());
        let is_done = Cell::new(false);
        let work = computer.work(async |task| {
            let Task::Quiz(quiz) = task else { unreachable!() };
            tried.borrow_mut().push(quiz.path.clone());
            is_done.set(quiz.path == "last");
            if quiz.path == "bad" {
                Err(Broken::new("bad").into())
            } else {
                Ok(())
            }
        });
        let more = async {
            while tried.borrow().len() < 2 {
                actix_web::rt::task::yield_now().await;
            }
            // It doesn't have to look for this one
            computer.later(vec![task("last")]).await.unwrap();
            while !is_done.get() || computer.due().await.is_some() {
                actix_web::rt::task::yield_now().await;
            }
        };
        actix_web::rt::time::timeout(Duration::from_secs(10), async {
            futures_util::future::select(Box::pin(work), Box::pin(more)).await;
        })
        .await
        .unwrap();
        assert_eq!(*tried.borrow(), ["bad", "good", "last"]);
        let left = computer
            .database
            .lock()
            .query_row("SELECT task, tried, due FROM tasks", [], |row| {
                Ok((row.get::<_, String>(0)?, row.get::<_, u32>(1)?, row.get::<_, i64>(2)?))
            });
        let (left, tried, due) = left.unwrap();
        assert!(left.contains("bad") && tried == 1 && due > now() + 500);
        std::fs::remove_dir_all(dir).unwrap();
    }
}
