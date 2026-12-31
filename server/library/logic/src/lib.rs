//! The library: quizzes people published, looked up in a copy of their Git repository that is
//! kept in a database. Also the search for free pictures to make a quiz with.
//!
//! This is what the library does wherever it runs. Where its rows are, [`Database`], and where it
//! keeps notes, [`Notes`], is up to the server around it.

mod browse;
pub mod images;
pub mod pictures;
mod query;
mod quiz;
mod ready_made;
mod search;

pub use browse::{browse, more};
pub use quiz::{exists, questions_key, quiz};
pub use ready_made::ready_made;

use serde::de::DeserializeOwned;

/// The tables, for a library that is new.
pub const SCHEMA: &str = include_str!("../schema.sql");

/// What a statement is given in place of a `?`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Value {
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

/// Something to ask the database, in SQLite's SQL.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Statement {
    /// With a `?` for each value
    pub sql: String,
    /// The values, in order
    pub values: Vec<Value>,
}

/// Where the library's rows are: SQLite, or something that speaks like it.
#[allow(async_fn_in_trait)]
pub trait Database {
    /// What goes wrong there
    type Error;

    /// Every row that answers the statement.
    ///
    /// # Errors
    ///
    /// When the database can't be reached, or its rows aren't what was expected.
    async fn rows<T: DeserializeOwned + Send + 'static>(&self, statement: Statement) -> Result<Vec<T>, Self::Error>;
}

/// Where to write down something short, to find it again until it is out of date.
#[allow(async_fn_in_trait)]
pub trait Notes {
    /// What was written there, if it is still good.
    async fn read(&self, name: &str) -> Option<String>;
    /// Writes it down for so many seconds. When that fails, it just isn't found again.
    async fn write(&self, name: &str, text: String, seconds: u64);
}

#[cfg(test)]
mod testing;
