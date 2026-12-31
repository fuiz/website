use std::time::Duration;

use bytes::Bytes;
use futures_util::future::LocalBoxFuture;
use serde::de::DeserializeOwned;
use server_common::Body;
use thiserror::Error;

use crate::Task;

/// What a statement is given in place of a `?`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Value {
    /// Nothing
    Null,
    /// Words
    Text(String),
    /// A whole number
    Number(u32),
}

impl From<&str> for Value {
    fn from(text: &str) -> Self {
        Self::Text(text.to_owned())
    }
}

impl From<String> for Value {
    fn from(text: String) -> Self {
        Self::Text(text)
    }
}

impl From<u32> for Value {
    fn from(number: u32) -> Self {
        Self::Number(number)
    }
}

impl<T: Into<Self>> From<Option<T>> for Value {
    fn from(value: Option<T>) -> Self {
        value.map_or(Self::Null, Into::into)
    }
}

/// Something to ask the database, in SQLite's SQL.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Statement {
    /// With a `?` for each value
    pub sql: String,
    /// The values, in order
    pub values: Vec<Value>,
}

impl Statement {
    pub(crate) fn new(sql: impl Into<String>, values: impl IntoIterator<Item = Value>) -> Self {
        Self {
            sql: sql.into(),
            values: values.into_iter().collect(),
        }
    }
}

/// Something the server around the library should be able to do didn't work.
#[derive(Debug, Error)]
#[error("{0}")]
pub struct Broken(String);

impl Broken {
    /// With what went wrong.
    #[allow(clippy::needless_pass_by_value, reason = "it is given to `map_err`")]
    pub fn new(why: impl ToString) -> Self {
        Self(why.to_string())
    }
}

/// What the library needs of the server around it.
///
/// The questions of a quiz are in the file named by its id, as JSON. Its pictures are in files
/// named `library/{id}/{picture}`.
#[allow(async_fn_in_trait, clippy::missing_errors_doc)]
pub trait Host: Clone + 'static {
    /// Every row that answers the statement.
    async fn rows<T: DeserializeOwned + Send + 'static>(&self, statement: Statement) -> Result<Vec<T>, Broken>;
    /// Changes something in the database: all of it, or nothing when that fails.
    async fn run(&self, statements: Vec<Statement>) -> Result<(), Broken>;

    /// What is in a file, if there is one with this name.
    async fn file(&self, name: &str) -> Result<Option<Body>, Broken>;
    /// Puts something into a file, in place of what is there.
    async fn store(&self, name: &str, bytes: Bytes, content_type: &'static str) -> Result<(), Broken>;
    /// The names of all files that start like this.
    async fn files(&self, start: &str) -> Result<Vec<String>, Broken>;
    /// Removes a file, if there is one.
    async fn remove(&self, name: &str) -> Result<(), Broken>;

    /// Something that was written down under this name, if it is still good.
    async fn note(&self, name: &str) -> Result<Option<String>, Broken>;
    /// Writes something down for so many seconds.
    async fn keep_note(&self, name: &str, text: String, seconds: u64) -> Result<(), Broken>;

    /// Has [`Library::run`](crate::Library::run) called with each of these before long.
    async fn later(&self, tasks: Vec<Task>) -> Result<(), Broken>;
    /// Goes on with something after the request that started it is over.
    fn spawn(&self, work: LocalBoxFuture<'static, ()>);
    /// Waits for so long.
    async fn wait(&self, time: Duration);

    /// Asks a language model for a list of words, if there is one. It is given back as JSON.
    async fn think(&self, instructions: &str, about: &str) -> Option<String>;
    /// A small version of a picture, if it is one.
    async fn thumbnail(&self, picture: Bytes) -> Option<Bytes>;
}
