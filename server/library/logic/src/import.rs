//! Fills the library from a copy of the repository on the same computer, as a sync would, without
//! asking GitLab for anything.

use bytes::Bytes;

use crate::{
    Broken, Error, Host,
    quiz_sync::{self, Files, Version},
    time,
};

/// A quiz in that copy.
#[derive(Debug, Clone)]
pub struct Import<'a> {
    /// Its directory, as in `community/{id}`
    pub directory: &'a str,
    /// What is in its `config.toml`
    pub config: &'a str,
    /// The last commit that changed it, if that is known
    pub commit: Option<String>,
    /// The hash of its directory, so that a full sync later leaves it alone
    pub tree: Option<String>,
    /// When it was first published and last changed, as Git writes that
    pub dates: Option<(String, String)>,
}

struct Local<F>(F);

impl<F: Fn(&str) -> Result<Option<Bytes>, Broken>> Files for Local<F> {
    async fn read(&self, path: &str) -> Result<Option<Bytes>, Error> {
        Ok(self.0(path)?)
    }
}

/// Puts a quiz into the library, with the pictures that `read` finds by their paths.
///
/// # Errors
///
/// When it isn't one, or it can't be stored.
pub async fn import(
    host: &impl Host,
    quiz: Import<'_>,
    read: impl Fn(&str) -> Result<Option<Bytes>, Broken>,
) -> Result<(), Error> {
    let date = |date: Option<&String>| date.and_then(|date| time::read(date)).unwrap_or_else(time::now);
    let dates = quiz.dates.as_ref();
    let version = Version {
        commit: quiz.commit,
        tree: quiz.tree,
        published: time::write(date(dates.map(|(first, _)| first))),
        updated: time::write(date(dates.map(|(_, last)| last))),
    };
    quiz_sync::put(host, &Local(read), quiz.directory, quiz.config, &version).await
}

/// Whether a directory with this name is a quiz, rather than one with more of them in it.
pub fn is_quiz(directory: &str) -> bool {
    crate::paths::is_quiz(directory)
}
