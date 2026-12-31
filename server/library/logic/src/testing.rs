//! A library in memory, for tests.

use rusqlite::{Connection, params, params_from_iter, types::ValueRef};
use serde::de::DeserializeOwned;

use crate::{Database, SCHEMA, Statement, Value};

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

pub(crate) struct Library(Connection);

impl Library {
    pub fn new() -> Self {
        let connection = Connection::open_in_memory().unwrap();
        connection.execute_batch(SCHEMA).unwrap();
        Self(connection)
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
        self.0
            .execute(
                sql,
                params![
                    id, title, author, language, subjects, grades, keywords, cover, generated, published
                ],
            )
            .unwrap();
    }
}

impl Database for Library {
    type Error = rusqlite::Error;

    async fn rows<T: DeserializeOwned + Send + 'static>(&self, statement: Statement) -> Result<Vec<T>, Self::Error> {
        let values = statement.values.into_iter().map(|value| match value {
            Value::Text(text) => rusqlite::types::Value::from(text),
            Value::Number(number) => number.into(),
        });
        let mut prepared = self.0.prepare(&statement.sql)?;
        let names: Vec<String> = prepared.column_names().into_iter().map(str::to_owned).collect();
        let rows = prepared.query_map(params_from_iter(values), |row| {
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
        })?;
        rows.collect()
    }
}
