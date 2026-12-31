//! Google Drive, as far as a backup needs it.

use std::time::Duration;

use reqwest::{Client, Method, RequestBuilder, Response, StatusCode};
use serde::{Deserialize, Serialize};
use serde_json::{Number, json};
use server_common::{
    login::{Credentials, Login, Provider, SameSite},
    random,
};

use crate::Error;

/// How long Google has to answer, with a large picture on the way.
const PATIENCE: Duration = Duration::from_secs(120);

/// Google, and what it knows this site by.
#[derive(Debug, Clone)]
pub(crate) struct Google {
    pub accounts: Provider,
    /// Has the files
    pub api: String,
}

impl Google {
    pub(crate) fn new(credentials: Credentials) -> Self {
        let accounts = Provider {
            credentials,
            authorize: "https://accounts.google.com/o/oauth2/v2/auth".to_owned(),
            tokens: "https://oauth2.googleapis.com/token".to_owned(),
            ask_for: &[
                // Only a folder of this site's own, and nothing else that is in their Drive
                ("scope", "https://www.googleapis.com/auth/drive.appdata"),
                // Also while they are away, or it would end in an hour
                ("access_type", "offline"),
                ("prompt", "consent"),
            ],
            cookie: "google",
            // Pages only ask for a backup once they are open
            same_site: SameSite::Strict,
            state_cookie: "oauth_state",
            page_cookie: "oauth_return",
            http: Client::new(),
        };
        Self {
            accounts,
            api: "https://www.googleapis.com".to_owned(),
        }
    }

    /// The Drive of whoever this login is from.
    pub(crate) fn drive<'a>(&'a self, login: &'a mut Login) -> Drive<'a> {
        Drive { google: self, login }
    }
}

/// Which version of a quiz or a report a file is. Drive keeps it beside the file, as text.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub(crate) struct Version {
    pub version_id: String,
    pub last_edited: String,
}

impl Default for Version {
    fn default() -> Self {
        let none = || "0".to_owned();
        Self {
            version_id: none(),
            last_edited: none(),
        }
    }
}

/// Text that should be a number.
pub(crate) fn number(text: &str) -> Number {
    text.parse().unwrap_or_else(|_| 0.into())
}

/// A file in the Drive.
#[derive(Debug, Clone, Deserialize)]
pub(crate) struct File {
    pub id: String,
    pub name: String,
    /// Left out by Google when there is nothing there
    #[serde(default, rename = "properties")]
    pub version: Version,
}

/// What goes in a file.
pub(crate) struct Content<'a> {
    pub mime_type: &'a str,
    pub text: &'a str,
}

/// The folder in someone's Drive that is for this site.
pub(crate) struct Drive<'a> {
    google: &'a Google,
    login: &'a mut Login,
}

impl Drive<'_> {
    /// Asks Google for something, with a new login if this one is too old.
    async fn ask(
        &mut self,
        method: Method,
        path: &str,
        more: impl Fn(RequestBuilder) -> RequestBuilder,
    ) -> Result<Response, Error> {
        let address = format!("{}{path}", self.google.api);
        let send = |token: &str| {
            let request = self.google.accounts.http.request(method.clone(), &address);
            more(request).bearer_auth(token).timeout(PATIENCE).send()
        };
        let mut response = send(&self.login.access_token).await?;
        if response.status() == StatusCode::UNAUTHORIZED {
            let refreshed = self.google.accounts.refresh(self.login).await?;
            *self.login = refreshed.ok_or(Error::LoggedOut)?;
            response = send(&self.login.access_token).await?;
        }
        match response.status() {
            StatusCode::UNAUTHORIZED => Err(Error::LoggedOut),
            StatusCode::NOT_FOUND => Err(Error::NotFound),
            _ => Ok(response.error_for_status()?),
        }
    }

    /// The files whose `field` is this.
    pub(crate) async fn find(&mut self, field: &str, value: &str) -> Result<Vec<File>, Error> {
        #[derive(Deserialize)]
        #[serde(rename_all = "camelCase")]
        struct Page {
            #[serde(default)]
            files: Vec<File>,
            next_page_token: Option<String>,
        }

        let value = value.replace('\\', r"\\").replace('\'', r"\'");
        let mut query = vec![
            ("q", format!("{field} = '{value}'")),
            ("fields", "nextPageToken, files(id, name, properties)".to_owned()),
            ("spaces", "appDataFolder".to_owned()),
            ("pageSize", "1000".to_owned()),
        ];
        let mut found = Vec::new();
        loop {
            let response = self
                .ask(Method::GET, "/drive/v3/files", |request| request.query(&query))
                .await?;
            let page: Page = response.json().await?;
            found.extend(page.files);
            let Some(token) = page.next_page_token else {
                return Ok(found);
            };
            query.truncate(4);
            query.push(("pageToken", token));
        }
    }

    /// The version a file is right now, which a search can be behind on.
    pub(crate) async fn version(&mut self, file: &File) -> Result<Version, Error> {
        #[derive(Deserialize)]
        struct Properties {
            #[serde(default)]
            properties: Version,
        }

        let path = format!("/drive/v3/files/{}", file.id);
        let response = self.ask(Method::GET, &path, |request| request.query(&[("fields", "properties")]));
        let Properties { properties } = response.await?.json().await?;
        Ok(properties)
    }

    /// What is in a file.
    pub(crate) async fn text(&mut self, file: &File) -> Result<String, Error> {
        let path = format!("/drive/v3/files/{}", file.id);
        let response = self.ask(Method::GET, &path, |request| request.query(&[("alt", "media")]));
        Ok(response.await?.text().await?)
    }

    pub(crate) async fn delete(&mut self, file: &File) -> Result<(), Error> {
        let path = format!("/drive/v3/files/{}", file.id);
        self.ask(Method::DELETE, &path, |request| request).await?;
        Ok(())
    }

    pub(crate) async fn create(
        &mut self,
        name: &str,
        mime_type: &str,
        version: Option<&Version>,
        content: &Content<'_>,
    ) -> Result<(), Error> {
        let mut about = json!({ "name": name, "mimeType": mime_type, "parents": ["appDataFolder"] });
        if let Some(version) = version {
            about["properties"] = json!(version);
        }
        self.upload(Method::POST, "/upload/drive/v3/files", &about, content)
            .await
    }

    pub(crate) async fn replace(&mut self, file: &File, version: &Version, content: &Content<'_>) -> Result<(), Error> {
        let path = format!("/upload/drive/v3/files/{}", file.id);
        self.upload(Method::PATCH, &path, &json!({ "properties": version }), content)
            .await
    }

    /// Sends a file and what is said about it, which Google takes in one go.
    async fn upload(
        &mut self,
        method: Method,
        path: &str,
        about: &serde_json::Value,
        content: &Content<'_>,
    ) -> Result<(), Error> {
        let boundary = format!("fuiz_{:032x}", u128::from_ne_bytes(random()));
        let Content { mime_type, text } = content;
        let body = [
            &format!("--{boundary}"),
            "Content-Type: application/json; charset=UTF-8",
            "",
            &about.to_string(),
            &format!("--{boundary}"),
            &format!("Content-Type: {mime_type}"),
            "",
            text,
            &format!("--{boundary}--"),
        ];
        let body = bytes::Bytes::from(body.join("\r\n"));
        let kind = format!("multipart/related; boundary={boundary}");
        self.ask(method, path, |request| {
            let request = request.query(&[("uploadType", "multipart")]);
            request.header(http::header::CONTENT_TYPE, &kind).body(body.clone())
        })
        .await?;
        Ok(())
    }
}
