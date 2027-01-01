//! Google Drive, as far as a backup needs it. Everything is in one hidden folder, where the type
//! of a file says what it is, and what its version is stands beside it.

use reqwest::{Client, Method, Response};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use server_common::{
    login::{Credentials, Provider, SameSite},
    random,
};

use crate::{
    Error,
    account::{Account, Cloud},
    files::{Kind, Storage, Upload, Version},
};

pub(crate) fn cloud(credentials: Credentials) -> Cloud {
    Cloud {
        accounts: Provider {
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
            cookies: &["google"],
            // Pages only ask for a backup once they are open
            same_site: SameSite::Strict,
            state_cookie: "oauth_state",
            page_cookie: "oauth_return",
            http: Client::new(),
        },
        api: "https://www.googleapis.com".to_owned(),
    }
}

impl Kind {
    /// The type that tells it apart in Drive.
    fn mime_type(self) -> &'static str {
        match self {
            Self::Quiz => "application/json",
            Self::Report => "application/vnd.fuiz.report+json",
            Self::Picture => "text/plain",
        }
    }
}

/// A version as it stands beside a file, where there is only room for text.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct Properties {
    version_id: String,
    last_edited: String,
}

impl From<&Properties> for Version {
    fn from(properties: &Properties) -> Self {
        let number = |text: &str| text.parse().unwrap_or_else(|_| 0.into());
        Self {
            version_id: number(&properties.version_id),
            last_edited: number(&properties.last_edited),
        }
    }
}

impl From<&Version> for Properties {
    fn from(version: &Version) -> Self {
        Self {
            version_id: version.version_id.to_string(),
            last_edited: version.last_edited.to_string(),
        }
    }
}

/// A file in the Drive.
#[derive(Debug, Clone, Deserialize)]
struct File {
    id: String,
    name: String,
    /// Left out by Google when there is nothing there
    #[serde(default)]
    properties: Properties,
}

/// The folder in someone's Drive that is for this site.
pub(crate) struct Drive<'a>(pub Account<'a>);

impl Drive<'_> {
    fn address(&self, path: &str) -> String {
        format!("{}{path}", self.0.cloud.api)
    }

    /// The files whose `field` is this.
    async fn find(&mut self, field: &str, value: &str) -> Result<Vec<File>, Error> {
        #[derive(Deserialize)]
        #[serde(rename_all = "camelCase")]
        struct Page {
            #[serde(default)]
            files: Vec<File>,
            next_page_token: Option<String>,
        }

        let address = self.address("/drive/v3/files");
        let value = value.replace('\\', r"\\").replace('\'', r"\'");
        let mut query = vec![
            ("q", format!("{field} = '{value}'")),
            ("fields", "nextPageToken, files(id, name, properties)".to_owned()),
            ("spaces", "appDataFolder".to_owned()),
            ("pageSize", "1000".to_owned()),
        ];
        let mut found = Vec::new();
        loop {
            let response = self.0.ask(Method::GET, &address, |request| request.query(&query));
            let page: Page = response.await?.json().await?;
            found.extend(page.files);
            let Some(token) = page.next_page_token else {
                return Ok(found);
            };
            query.truncate(4);
            query.push(("pageToken", token));
        }
    }

    /// The files with this name, the newest first. There can be more than one, as Drive lets two
    /// tabs or devices each create it.
    async fn named(&mut self, kind: Kind, name: &str) -> Result<Vec<File>, Error> {
        let mut files = self.find("name", name).await?;
        if files.is_empty() && kind == Kind::Picture {
            // What pictures were called at first, in 2024
            files = self.find("name", &format!("{name}.txt")).await?;
        }
        let number = |file: &File| Version::from(&file.properties).number();
        files.sort_by(|a, b| number(b).total_cmp(&number(a)));
        Ok(files)
    }

    async fn newest(&mut self, kind: Kind, name: &str) -> Result<File, Error> {
        let files = self.named(kind, name).await?;
        files.into_iter().next().ok_or(Error::NotFound)
    }

    async fn get(&mut self, file: &File, query: (&str, &str)) -> Result<Response, Error> {
        let address = self.address(&format!("/drive/v3/files/{}", file.id));
        self.0
            .ask(Method::GET, &address, |request| request.query(&[query]))
            .await
    }

    /// The version a file is right now, which a search can be behind on.
    async fn version(&mut self, file: &File) -> Result<Version, Error> {
        #[derive(Deserialize)]
        struct About {
            #[serde(default)]
            properties: Properties,
        }

        let about: About = self.get(file, ("fields", "properties")).await?.json().await?;
        Ok((&about.properties).into())
    }

    /// Sends a file and what is said about it, which Google takes in one go.
    async fn upload(&mut self, method: Method, path: &str, about: &Value, upload: &Upload) -> Result<(), Error> {
        let mime_type = match upload.kind {
            Kind::Quiz | Kind::Report => "application/json",
            Kind::Picture => "text/plain",
        };
        let boundary = format!("fuiz_{:032x}", u128::from_ne_bytes(random()));
        let body = [
            &format!("--{boundary}"),
            "Content-Type: application/json; charset=UTF-8",
            "",
            &about.to_string(),
            &format!("--{boundary}"),
            &format!("Content-Type: {mime_type}"),
            "",
            &upload.text,
            &format!("--{boundary}--"),
        ];
        let body = bytes::Bytes::from(body.join("\r\n"));
        let kind = format!("multipart/related; boundary={boundary}");
        let address = self.address(&format!("/upload{path}"));
        self.0
            .ask(method, &address, |request| {
                let request = request.query(&[("uploadType", "multipart")]);
                request.header(http::header::CONTENT_TYPE, &kind).body(body.clone())
            })
            .await?;
        Ok(())
    }
}

impl Storage for Drive<'_> {
    async fn list(&mut self, kind: Kind) -> Result<Vec<(String, Version)>, Error> {
        let files = self.find("mimeType", kind.mime_type()).await?;
        let listed = files.into_iter().map(|file| (file.name, (&file.properties).into()));
        Ok(listed.collect())
    }

    async fn read(&mut self, kind: Kind, name: &str) -> Result<(String, Version), Error> {
        let file = self.newest(kind, name).await?;
        let mut version = Version::from(&file.properties);
        for _ in 0..4 {
            let text = self.get(&file, ("alt", "media")).await?.text().await?;
            if kind != Kind::Quiz {
                return Ok((text, version));
            }
            // It may be replaced while it is read
            let now = self.version(&file).await?;
            if now == version {
                return Ok((text, version));
            }
            version = now;
        }
        Err(Error::KeptChanging)
    }

    async fn exists(&mut self, kind: Kind, name: &str) -> Result<bool, Error> {
        Ok(!self.named(kind, name).await?.is_empty())
    }

    async fn create(&mut self, name: &str, upload: &Upload) -> Result<(), Error> {
        let mut about = json!({ "name": name, "mimeType": upload.kind.mime_type(), "parents": ["appDataFolder"] });
        if let Some(version) = &upload.version {
            about["properties"] = json!(Properties::from(version));
        }
        self.upload(Method::POST, "/drive/v3/files", &about, upload).await
    }

    async fn replace(&mut self, name: &str, upload: &Upload, replaces: Option<&str>) -> Result<(), Error> {
        let file = self.newest(upload.kind, name).await?;
        if replaces.is_some() {
            self.version(&file).await?.require(replaces)?;
        }
        let about = json!({ "properties": upload.version.as_ref().map(Properties::from) });
        let path = format!("/drive/v3/files/{}", file.id);
        self.upload(Method::PATCH, &path, &about, upload).await
    }

    async fn delete(&mut self, kind: Kind, name: &str, replaces: Option<&str>) -> Result<(), Error> {
        let files = self.named(kind, name).await?;
        let newest = files.first().ok_or(Error::NotFound)?;
        if replaces.is_some() {
            self.version(newest).await?.require(replaces)?;
        }
        for file in &files {
            let address = self.address(&format!("/drive/v3/files/{}", file.id));
            match self.0.ask(Method::DELETE, &address, |request| request).await {
                // Someone else was quicker
                Ok(_) | Err(Error::NotFound) => {}
                Err(error) => return Err(error),
            }
        }
        Ok(())
    }
}
