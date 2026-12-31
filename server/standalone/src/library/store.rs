//! Where the library is kept on a computer: its rows in SQLite, and the rest in files.

use std::{
    collections::HashMap,
    path::{Path, PathBuf},
    sync::Arc,
    time::{Duration, Instant},
};

use actix_web::web;
use parking_lot::Mutex;
use rusqlite::{Connection, params_from_iter, types::ValueRef};
use serde::de::DeserializeOwned;
use thiserror::Error;

/// How long to wait for the website while it writes to the same database.
const PATIENCE: Duration = Duration::from_secs(5);

#[derive(Debug, Error)]
pub enum Error {
    #[error("{0}")]
    Sql(#[from] rusqlite::Error),
    #[error("a row isn't what it should be: {0}")]
    Row(#[from] serde_json::Error),
    #[error("{0}")]
    Stopped(#[from] actix_web::error::BlockingError),
}

/// The rows, in SQLite.
pub struct Rows(Arc<Mutex<Connection>>);

impl Rows {
    /// Opens the database, and makes it when there is none.
    pub fn open(path: &Path) -> Result<Self, Box<dyn std::error::Error>> {
        if let Some(dir) = path.parent() {
            std::fs::create_dir_all(dir)?;
        }
        Ok(Self::of(Connection::open(path)?)?)
    }

    fn of(connection: Connection) -> rusqlite::Result<Self> {
        connection.busy_timeout(PATIENCE)?;
        connection.pragma_update(None, "journal_mode", "WAL")?;
        if !connection.table_exists(None, "fuizzes")? {
            connection.execute_batch(library::SCHEMA)?;
        }
        Ok(Self(Arc::new(Mutex::new(connection))))
    }

    #[cfg(test)]
    pub fn with(sql: &str) -> Self {
        let connection = Connection::open_in_memory().unwrap();
        let rows = Self::of(connection).unwrap();
        rows.0.lock().execute_batch(sql).unwrap();
        rows
    }
}

fn query<T: DeserializeOwned>(connection: &Connection, statement: library::Statement) -> Result<Vec<T>, Error> {
    let values = statement.values.into_iter().map(|value| match value {
        library::Value::Text(text) => rusqlite::types::Value::from(text),
        library::Value::Number(number) => number.into(),
    });
    let mut prepared = connection.prepare_cached(&statement.sql)?;
    let names: Vec<String> = prepared.column_names().into_iter().map(str::to_owned).collect();
    let mut rows = prepared.query(params_from_iter(values))?;
    let mut found = Vec::new();
    while let Some(row) = rows.next()? {
        let mut object = serde_json::Map::new();
        for (i, name) in names.iter().enumerate() {
            let value = match row.get_ref(i)? {
                ValueRef::Null | ValueRef::Blob(_) => serde_json::Value::Null,
                ValueRef::Integer(number) => number.into(),
                ValueRef::Real(number) => number.into(),
                ValueRef::Text(text) => String::from_utf8_lossy(text).into(),
            };
            object.insert(name.clone(), value);
        }
        found.push(serde_json::from_value(object.into())?);
    }
    Ok(found)
}

impl library::Database for Rows {
    type Error = Error;

    async fn rows<T: DeserializeOwned + Send + 'static>(&self, statement: library::Statement) -> Result<Vec<T>, Error> {
        let connection = self.0.clone();
        // Elsewhere, as a search can take long enough for a game to notice
        web::block(move || query(&connection.lock(), statement)).await?
    }
}

/// The questions and pictures of quizzes, in files.
pub struct Files(pub PathBuf);

impl Files {
    pub async fn questions(&self, key: &str) -> Option<String> {
        tokio::fs::read_to_string(self.0.join(format!("{key}.json"))).await.ok()
    }

    pub async fn picture(&self, key: &str) -> Option<Vec<u8>> {
        tokio::fs::read(self.0.join("binary").join(key)).await.ok()
    }
}

/// Notes in memory. After a restart they are found out again.
#[derive(Default)]
pub struct Notes(Mutex<HashMap<String, (String, Instant)>>);

impl library::Notes for Notes {
    async fn read(&self, name: &str) -> Option<String> {
        let notes = self.0.lock();
        let (text, until) = notes.get(name)?;
        (*until > Instant::now()).then(|| text.clone())
    }

    async fn write(&self, name: &str, text: String, seconds: u64) {
        let until = Instant::now() + Duration::from_secs(seconds);
        self.0.lock().insert(name.to_owned(), (text, until));
    }
}
