//! Quizzes, reports and pictures, each a file in someone's cloud.

use std::collections::BTreeMap;

use bytes::Bytes;
use http::{HeaderValue, StatusCode};
use serde::{Deserialize, Serialize};
use serde_json::{Number, json, value::RawValue};
use server_common::{Answer, empty, json, text};

use crate::Error;

/// What a file is.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Kind {
    Quiz,
    Report,
    Picture,
}

/// Which version of a quiz or a report a file is.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct Version {
    pub version_id: Number,
    pub last_edited: Number,
}

impl Default for Version {
    fn default() -> Self {
        Self {
            version_id: 0.into(),
            last_edited: 0.into(),
        }
    }
}

impl Version {
    /// What the website calls it when it asks for that one to be replaced.
    pub(crate) fn mark(&self) -> String {
        format!("{}.{}", self.version_id, self.last_edited)
    }

    /// Of two with the same name, the one with the highest number counts.
    pub(crate) fn number(&self) -> f64 {
        self.version_id.as_f64().unwrap_or_default()
    }

    /// Refuses when this is no longer the version that is to be replaced, as somebody else was
    /// first.
    pub(crate) fn require(&self, replaces: Option<&str>) -> Result<(), Error> {
        // Not asked for with reports, nor by an older version of the website
        if replaces.is_none_or(|replaces| replaces == self.mark()) {
            Ok(())
        } else {
            Err(Error::Changed)
        }
    }
}

/// Where someone's files are. Each cloud has its own way to tell them apart and to keep the
/// version of each where a list has it.
pub(crate) trait Storage {
    /// The names of the quizzes or the reports there are, and which version each is.
    async fn list(&mut self, kind: Kind) -> Result<Vec<(String, Version)>, Error>;

    /// What is in a file, and the version that is.
    async fn read(&mut self, kind: Kind, name: &str) -> Result<(String, Version), Error>;

    async fn exists(&mut self, kind: Kind, name: &str) -> Result<bool, Error>;

    /// Puts something in a new file.
    async fn create(&mut self, name: &str, upload: &Upload) -> Result<(), Error>;

    /// Puts another version in the place of the one that `replaces` says.
    async fn replace(&mut self, name: &str, upload: &Upload, replaces: Option<&str>) -> Result<(), Error>;

    /// Deletes all there is with this name.
    async fn delete(&mut self, kind: Kind, name: &str, replaces: Option<&str>) -> Result<(), Error>;
}

/// A quiz or a report as the website sends it.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Sent<'a> {
    #[serde(default)]
    version_id: Option<Number>,
    #[serde(default)]
    last_edited: Option<Number>,
    #[serde(borrow, default)]
    config: Option<&'a RawValue>,
}

/// Something that is to be put in a file.
pub(crate) struct Upload {
    pub kind: Kind,
    /// Not for pictures, which are named after what they look like
    pub version: Option<Version>,
    pub text: String,
}

impl Upload {
    pub(crate) fn new(kind: Kind, body: &Bytes) -> Result<Self, Error> {
        let not_that = |_| Error::BadRequest("that is not one");
        let body = str::from_utf8(body).map_err(|_| Error::BadRequest("that is no text"))?;
        if kind == Kind::Picture {
            return Ok(Self {
                kind,
                version: None,
                text: body.to_owned(),
            });
        }
        let sent: Sent = serde_json::from_str(body).map_err(not_that)?;
        let version = Version {
            version_id: sent.version_id.unwrap_or_else(|| 0.into()),
            last_edited: sent.last_edited.unwrap_or_else(|| 0.into()),
        };
        let text = if kind == Kind::Quiz {
            let config = sent.config.ok_or(Error::BadRequest("there is no quiz in it"))?;
            config.get().to_owned()
        } else {
            // The rest is kept beside it
            let mut report: BTreeMap<String, &RawValue> = serde_json::from_str(body).map_err(not_that)?;
            report.retain(|name, _| !["uniqueId", "versionId", "lastEdited"].contains(&name.as_str()));
            serde_json::to_string(&report).map_err(not_that)?
        };
        Ok(Self {
            kind,
            version: Some(version),
            text,
        })
    }
}

pub(crate) async fn list(storage: &mut impl Storage, kind: Kind) -> Result<Answer, Error> {
    #[derive(Serialize)]
    #[serde(rename_all = "camelCase")]
    struct Listed {
        unique_id: String,
        last_edited: Number,
        version_id: Number,
    }

    let files = storage.list(kind).await?;
    let listed = files.into_iter().map(|(unique_id, version)| Listed {
        unique_id,
        last_edited: version.last_edited,
        version_id: version.version_id,
    });
    Ok(json(&listed.collect::<Vec<_>>()))
}

pub(crate) async fn read(storage: &mut impl Storage, kind: Kind, name: &str) -> Result<Answer, Error> {
    let (content, version) = storage.read(kind, name).await?;
    // In 2024, there was nothing around the picture itself
    if kind == Kind::Picture && content.starts_with("data:") {
        return Ok(json(&json!({ "Image": { "Base64": { "data": content, "alt": "" } } })));
    }
    let mut response = text("application/json", content);
    if kind == Kind::Quiz {
        for (name, value) in [
            ("x-version-id", version.version_id),
            ("x-last-edited", version.last_edited),
        ] {
            let value = HeaderValue::from_str(&value.to_string()).expect("a number fits there");
            response.headers_mut().insert(name, value);
        }
    }
    Ok(response)
}

pub(crate) async fn exists(storage: &mut impl Storage, kind: Kind, name: &str) -> Result<Answer, Error> {
    if storage.exists(kind, name).await? {
        Ok(empty(StatusCode::OK))
    } else {
        Err(Error::NotFound)
    }
}

pub(crate) async fn create(storage: &mut impl Storage, name: &str, upload: &Upload) -> Result<Answer, Error> {
    if storage.exists(upload.kind, name).await? {
        return match upload.kind {
            // It is named after what it looks like, so it is the same one
            Kind::Picture => Ok(empty(StatusCode::OK)),
            Kind::Quiz | Kind::Report => Err(Error::AlreadyThere),
        };
    }
    storage.create(name, upload).await?;
    Ok(empty(StatusCode::CREATED))
}

pub(crate) async fn replace(
    storage: &mut impl Storage,
    name: &str,
    upload: &Upload,
    replaces: Option<&str>,
) -> Result<Answer, Error> {
    storage.replace(name, upload, replaces).await?;
    Ok(empty(StatusCode::OK))
}

pub(crate) async fn delete(
    storage: &mut impl Storage,
    kind: Kind,
    name: &str,
    replaces: Option<&str>,
) -> Result<Answer, Error> {
    storage.delete(kind, name, replaces).await?;
    Ok(empty(StatusCode::NO_CONTENT))
}
