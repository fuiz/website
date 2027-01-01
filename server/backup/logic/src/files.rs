//! Quizzes, reports and pictures, each a file in the Drive.

use std::collections::BTreeMap;

use bytes::Bytes;
use http::{HeaderValue, StatusCode};
use serde::{Deserialize, Serialize};
use serde_json::{Number, json, value::RawValue};
use server_common::{Answer, empty, json, text};

use crate::{
    Error,
    drive::{Content, Drive, File, Version, number},
};

const JSON: &str = "application/json";

/// What a file is. They are all in one folder, where only the type in Drive tells them apart.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Kind {
    Quiz,
    Report,
    Picture,
}

impl Kind {
    fn mime_type(self) -> &'static str {
        match self {
            Self::Quiz => "application/json",
            Self::Report => "application/vnd.fuiz.report+json",
            Self::Picture => "text/plain",
        }
    }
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
    kind: Kind,
    version: Option<Version>,
    text: String,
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
        let text = |number: Option<Number>| number.unwrap_or_else(|| 0.into()).to_string();
        let version = Version {
            version_id: text(sent.version_id),
            last_edited: text(sent.last_edited),
        };
        let text = if kind == Kind::Quiz {
            let config = sent.config.ok_or(Error::BadRequest("there is no quiz in it"))?;
            config.get().to_owned()
        } else {
            // Drive keeps the rest beside the file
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

    fn content(&self) -> Content<'_> {
        Content {
            mime_type: match self.kind {
                Kind::Quiz | Kind::Report => "application/json",
                Kind::Picture => "text/plain",
            },
            text: &self.text,
        }
    }
}

/// What the website calls a version when it asks for that one to be replaced.
fn mark(version: &Version) -> String {
    format!("{}.{}", number(&version.version_id), number(&version.last_edited))
}

/// The files with this name, the newest first. There can be more than one, as Drive lets two tabs
/// or devices each create it.
async fn named(drive: &mut Drive<'_>, kind: Kind, name: &str) -> Result<Vec<File>, Error> {
    let mut files = drive.find("name", name).await?;
    if files.is_empty() && kind == Kind::Picture {
        // What pictures were called at first, in 2024
        files = drive.find("name", &format!("{name}.txt")).await?;
    }
    let id = |file: &File| number(&file.version.version_id).as_f64().unwrap_or_default();
    files.sort_by(|a, b| id(b).total_cmp(&id(a)));
    Ok(files)
}

async fn newest(drive: &mut Drive<'_>, kind: Kind, name: &str) -> Result<File, Error> {
    named(drive, kind, name)
        .await?
        .into_iter()
        .next()
        .ok_or(Error::NotFound)
}

/// Refuses when a file is no longer the version it is meant to be, as somebody else was first.
async fn require(drive: &mut Drive<'_>, file: &File, replaces: Option<&str>) -> Result<(), Error> {
    // Not asked for with reports, nor by an older version of the website
    let Some(replaces) = replaces else { return Ok(()) };
    if mark(&drive.version(file).await?) == replaces {
        Ok(())
    } else {
        Err(Error::Changed)
    }
}

/// The quizzes or the reports there are, and which version each is.
pub(crate) async fn list(drive: &mut Drive<'_>, kind: Kind) -> Result<Answer, Error> {
    #[derive(Serialize)]
    #[serde(rename_all = "camelCase")]
    struct Listed {
        unique_id: String,
        last_edited: Number,
        version_id: Number,
    }

    let files = drive.find("mimeType", kind.mime_type()).await?;
    let listed = files.into_iter().map(|file| Listed {
        unique_id: file.name,
        last_edited: number(&file.version.last_edited),
        version_id: number(&file.version.version_id),
    });
    Ok(json(&listed.collect::<Vec<_>>()))
}

pub(crate) async fn read(drive: &mut Drive<'_>, kind: Kind, name: &str) -> Result<Answer, Error> {
    let file = newest(drive, kind, name).await?;
    if kind != Kind::Quiz {
        let content = drive.text(&file).await?;
        // Back then, there was nothing around the picture itself
        if kind == Kind::Picture && content.starts_with("data:") {
            return Ok(json(&json!({ "Image": { "Base64": { "data": content, "alt": "" } } })));
        }
        return Ok(text(JSON, content));
    }
    let (content, version) = read_version(drive, file).await?;
    let mut response = text(JSON, content);
    for (name, value) in [
        ("x-version-id", &version.version_id),
        ("x-last-edited", &version.last_edited),
    ] {
        let value = HeaderValue::from_str(&number(value).to_string()).expect("a number fits there");
        response.headers_mut().insert(name, value);
    }
    Ok(response)
}

/// What is in a file and the version that is, though it may be replaced while it is read.
async fn read_version(drive: &mut Drive<'_>, file: File) -> Result<(String, Version), Error> {
    let mut version = file.version.clone();
    for _ in 0..4 {
        let text = drive.text(&file).await?;
        let now = drive.version(&file).await?;
        if mark(&now) == mark(&version) {
            return Ok((text, version));
        }
        version = now;
    }
    Err(Error::KeptChanging)
}

pub(crate) async fn exists(drive: &mut Drive<'_>, kind: Kind, name: &str) -> Result<Answer, Error> {
    newest(drive, kind, name).await?;
    Ok(empty(StatusCode::OK))
}

pub(crate) async fn create(drive: &mut Drive<'_>, name: &str, upload: Upload) -> Result<Answer, Error> {
    if !named(drive, upload.kind, name).await?.is_empty() {
        return match upload.kind {
            // It is named after what it looks like, so it is the same one
            Kind::Picture => Ok(empty(StatusCode::OK)),
            Kind::Quiz | Kind::Report => Err(Error::AlreadyThere),
        };
    }
    let mime_type = upload.kind.mime_type();
    drive
        .create(name, mime_type, upload.version.as_ref(), &upload.content())
        .await?;
    Ok(empty(StatusCode::CREATED))
}

/// Puts another version in the place of the one that `replaces` says.
pub(crate) async fn replace(
    drive: &mut Drive<'_>,
    name: &str,
    upload: Upload,
    replaces: Option<&str>,
) -> Result<Answer, Error> {
    let file = newest(drive, upload.kind, name).await?;
    require(drive, &file, replaces).await?;
    drive
        .replace(&file, &upload.version.clone().unwrap_or_default(), &upload.content())
        .await?;
    Ok(empty(StatusCode::OK))
}

pub(crate) async fn delete(
    drive: &mut Drive<'_>,
    kind: Kind,
    name: &str,
    replaces: Option<&str>,
) -> Result<Answer, Error> {
    let files = named(drive, kind, name).await?;
    require(drive, files.first().ok_or(Error::NotFound)?, replaces).await?;
    for file in &files {
        match drive.delete(file).await {
            // Someone else was quicker
            Ok(()) | Err(Error::NotFound) => {}
            Err(error) => return Err(error),
        }
    }
    Ok(empty(StatusCode::NO_CONTENT))
}
