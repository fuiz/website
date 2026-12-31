//! A server around the library that keeps everything in memory, for tests.

use std::{
    cell::RefCell,
    collections::{BTreeMap, HashMap},
    rc::Rc,
    time::Duration,
};

use bytes::Bytes;
use futures_util::future::{LocalBoxFuture, join_all};
use rusqlite::{Connection, params, params_from_iter, types::ValueRef};
use serde::de::DeserializeOwned;
use server_common::Body;

use crate::{Broken, Host, SCHEMA, Statement, Task, Value};

/// What matters of a quiz to who looks for it.
pub(crate) struct Entry<'a> {
    pub id: &'a str,
    pub title: &'a str,
    pub author: &'a str,
    pub language: &'a str,
    /// Lists, as JSON
    pub subjects: &'a str,
    pub grades: &'a str,
    pub keywords: &'a str,
    pub cover: Option<&'a str>,
    pub generated: bool,
    pub published: &'a str,
}

impl<'a> Entry<'a> {
    pub fn new(id: &'a str) -> Self {
        Self {
            id,
            title: id,
            author: "Someone",
            language: "en",
            subjects: "[]",
            grades: "[]",
            keywords: "[]",
            cover: None,
            generated: false,
            published: "2026-01-01",
        }
    }
}

#[derive(Clone)]
pub(crate) struct Memory(Rc<Inner>);

pub(crate) struct Inner {
    rows: Connection,
    pub files: RefCell<BTreeMap<String, Bytes>>,
    /// With for how many seconds each is good
    pub notes: RefCell<HashMap<String, (String, u64)>>,
    pub tasks: RefCell<Vec<Task>>,
    /// What the language model says
    pub thought: RefCell<Option<String>>,
    /// What went on after a request
    work: RefCell<Vec<LocalBoxFuture<'static, ()>>>,
}

impl std::ops::Deref for Memory {
    type Target = Inner;

    fn deref(&self) -> &Inner {
        &self.0
    }
}

impl Memory {
    pub fn new() -> Self {
        let rows = Connection::open_in_memory().unwrap();
        rows.execute_batch(SCHEMA).unwrap();
        Self(Rc::new(Inner {
            rows,
            files: RefCell::default(),
            notes: RefCell::default(),
            tasks: RefCell::default(),
            thought: RefCell::default(),
            work: RefCell::default(),
        }))
    }

    /// Waits for what went on after a request.
    pub async fn finish(&self) {
        let work = self.work.take();
        join_all(work).await;
    }

    /// The tasks that were queued.
    pub fn queued(&self) -> Vec<Task> {
        self.tasks.take()
    }

    /// A column of a quiz, as text, or nothing when there is no such quiz.
    pub fn column(&self, id: &str, column: &str) -> Option<String> {
        let sql = format!("SELECT CAST(coalesce({column}, 'null') AS TEXT) FROM fuizzes WHERE id = ?");
        self.rows.query_row(&sql, [id], |row| row.get(0)).ok()
    }

    pub fn add(&self, entry: &Entry) {
        let sql = "INSERT INTO fuizzes (id, storage_id, title, author, language, subjects, grades, keywords, \
            slides_count, thumbnail_file, generated, published_at) VALUES (?1, ?1, ?2, ?3, ?4, ?5, ?6, ?7, 5, ?8, ?9, ?10)";
        let Entry {
            id,
            title,
            author,
            language,
            subjects,
            grades,
            keywords,
            cover,
            generated,
            published,
        } = entry;
        self.rows
            .execute(
                sql,
                params![
                    id, title, author, language, subjects, grades, keywords, cover, generated, published
                ],
            )
            .unwrap();
    }
}

fn values(values: Vec<Value>) -> impl Iterator<Item = rusqlite::types::Value> {
    values.into_iter().map(|value| match value {
        Value::Null => rusqlite::types::Value::Null,
        Value::Text(text) => text.into(),
        Value::Number(number) => number.into(),
    })
}

impl Host for Memory {
    async fn rows<T: DeserializeOwned + Send + 'static>(&self, statement: Statement) -> Result<Vec<T>, Broken> {
        let mut prepared = self.rows.prepare(&statement.sql).map_err(Broken::new)?;
        let names: Vec<String> = prepared.column_names().into_iter().map(str::to_owned).collect();
        let values = params_from_iter(values(statement.values));
        let rows = prepared.query_map(values, |row| {
            let mut object = serde_json::Map::new();
            for (i, name) in names.iter().enumerate() {
                let value = match row.get_ref(i)? {
                    ValueRef::Integer(number) => number.into(),
                    ValueRef::Text(text) => String::from_utf8_lossy(text).into(),
                    _ => serde_json::Value::Null,
                };
                object.insert(name.clone(), value);
            }
            Ok(serde_json::from_value(object.into()).unwrap())
        });
        rows.and_then(Iterator::collect).map_err(Broken::new)
    }

    async fn run(&self, statements: Vec<Statement>) -> Result<(), Broken> {
        for Statement { sql, values: given } in statements {
            let done = self.rows.execute(&sql, params_from_iter(values(given)));
            done.map_err(Broken::new)?;
        }
        Ok(())
    }

    async fn file(&self, name: &str) -> Result<Option<Body>, Broken> {
        Ok(self.files.borrow().get(name).cloned().map(Body::Whole))
    }

    async fn store(&self, name: &str, bytes: Bytes, _: &'static str) -> Result<(), Broken> {
        self.files.borrow_mut().insert(name.to_owned(), bytes);
        Ok(())
    }

    async fn files(&self, start: &str) -> Result<Vec<String>, Broken> {
        let files = self.files.borrow();
        Ok(files.keys().filter(|name| name.starts_with(start)).cloned().collect())
    }

    async fn remove(&self, name: &str) -> Result<(), Broken> {
        self.files.borrow_mut().remove(name);
        Ok(())
    }

    async fn note(&self, name: &str) -> Result<Option<String>, Broken> {
        Ok(self.notes.borrow().get(name).map(|(text, _)| text.clone()))
    }

    async fn keep_note(&self, name: &str, text: String, seconds: u64) -> Result<(), Broken> {
        self.notes.borrow_mut().insert(name.to_owned(), (text, seconds));
        Ok(())
    }

    async fn later(&self, tasks: Vec<Task>) -> Result<(), Broken> {
        self.tasks.borrow_mut().extend(tasks);
        Ok(())
    }

    fn spawn(&self, work: LocalBoxFuture<'static, ()>) {
        self.work.borrow_mut().push(work);
    }

    async fn wait(&self, _: Duration) {}

    async fn think(&self, _: &str, _: &str) -> Option<String> {
        self.thought.borrow().clone()
    }

    async fn thumbnail(&self, picture: Bytes) -> Option<Bytes> {
        picture
            .starts_with(b"big")
            .then(|| Bytes::from_static(b"\x89PNG small"))
    }
}
