//! OneDrive, as far as a backup needs it. Microsoft gives this site a folder under `Apps`, with a
//! folder in it for each kind of file. People can see these, unlike those in Google Drive.
//!
//! OneDrive has nowhere beside a file to put its version, so that is in the name, for a list to
//! have it, and in the file too, for what is read to be sure of it.

use percent_encoding::{NON_ALPHANUMERIC, utf8_percent_encode};
use reqwest::{Client, Method, header};
use serde::{Deserialize, Serialize};
use serde_json::{Number, json, value::RawValue};
use server_common::login::{Credentials, Provider, SameSite};

use crate::{
    Error,
    account::{self, Account, Cloud, PATIENCE},
    files::{Kind, Storage, Upload, Version},
};

pub(crate) fn cloud(credentials: Credentials) -> Cloud {
    Cloud {
        accounts: Provider {
            credentials,
            // Both people's own accounts and those from a school
            authorize: "https://login.microsoftonline.com/common/oauth2/v2.0/authorize".to_owned(),
            tokens: "https://login.microsoftonline.com/common/oauth2/v2.0/token".to_owned(),
            ask_for: &[
                // Only a folder of this site's own, also while they are away
                ("scope", "Files.ReadWrite.AppFolder offline_access"),
                // Many have one from school and one of their own
                ("prompt", "select_account"),
            ],
            // Those of a school are longer than a cookie can be
            cookies: &["onedrive", "onedrive_2", "onedrive_3"],
            // Pages only ask for a backup once they are open
            same_site: SameSite::Strict,
            state_cookie: "onedrive_state",
            page_cookie: "onedrive_return",
            http: Client::new(),
        },
        api: "https://graph.microsoft.com/v1.0/me/drive".to_owned(),
    }
}

impl Kind {
    fn folder(self) -> &'static str {
        match self {
            Self::Quiz => "quizzes",
            Self::Report => "reports",
            Self::Picture => "pictures",
        }
    }
}

/// A file or a folder in the OneDrive.
#[derive(Debug, Clone, Deserialize)]
struct Item {
    id: String,
    name: String,
    /// Changes with everything that happens to it
    #[serde(rename = "eTag")]
    tag: String,
    /// Where to get what is in it, for a while
    #[serde(rename = "@microsoft.graph.downloadUrl")]
    download: Option<String>,
}

impl Item {
    /// The quiz or report it is and the version of that, as its name says. Other files, which
    /// people can put there themselves, are none.
    fn listed(&self) -> Option<(&str, Version)> {
        let mut parts = self.name.strip_suffix(".json")?.rsplitn(3, '_');
        let last_edited = parts.next()?.parse().ok()?;
        let version_id = parts.next()?.parse().ok()?;
        let version = Version {
            version_id,
            last_edited,
        };
        Some((parts.next()?, version))
    }
}

/// What a file is called.
fn file_name(name: &str, version: Option<&Version>) -> String {
    match version {
        Some(version) => format!("{name}_{}_{}.json", version.version_id, version.last_edited),
        None => format!("{name}.json"),
    }
}

/// What is in the file of a quiz or a report.
#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Saved<'a> {
    version_id: Number,
    last_edited: Number,
    #[serde(borrow)]
    content: &'a RawValue,
}

/// Something as it goes in a file.
fn to_save(upload: &Upload) -> Result<String, Error> {
    let Some(version) = upload.version.clone() else {
        return Ok(upload.text.clone());
    };
    let saved = Saved {
        version_id: version.version_id,
        last_edited: version.last_edited,
        content: serde_json::from_str(&upload.text).map_err(|_| Error::Damaged)?,
    };
    serde_json::to_string(&saved).map_err(|_| Error::Damaged)
}

/// The folder in someone's OneDrive that is for this site.
pub(crate) struct Drive<'a>(pub Account<'a>);

impl Drive<'_> {
    /// Where this site's folder has the files of a kind.
    fn folder(&self, kind: Kind) -> String {
        format!("{}/special/approot:/{}", self.0.cloud.api, kind.folder())
    }

    fn file(&self, kind: Kind, name: &str, version: Option<&Version>) -> String {
        let name = file_name(name, version);
        let name = utf8_percent_encode(&name, NON_ALPHANUMERIC);
        format!("{}/{name}", self.folder(kind))
    }

    fn item(&self, item: &Item) -> String {
        format!("{}/items/{}", self.0.cloud.api, item.id)
    }

    /// All there is in a folder.
    async fn all(&mut self, kind: Kind) -> Result<Vec<Item>, Error> {
        #[derive(Deserialize)]
        struct Page {
            value: Vec<Item>,
            #[serde(rename = "@odata.nextLink")]
            next: Option<String>,
        }

        let mut found = Vec::new();
        let mut next = Some(format!("{}:/children", self.folder(kind)));
        while let Some(address) = next {
            let page: Page = match self.0.ask(Method::GET, &address, |request| request).await {
                Ok(response) => response.json().await?,
                // The folder comes with the first file in it
                Err(Error::NotFound) => break,
                Err(error) => return Err(error),
            };
            found.extend(page.value);
            next = page.next;
        }
        Ok(found)
    }

    /// The files of a quiz or a report, the newest first. There is more than one when two devices
    /// each create it.
    async fn named(&mut self, kind: Kind, name: &str) -> Result<Vec<Item>, Error> {
        let mut found: Vec<_> = self.all(kind).await?;
        found.retain(|item| item.listed().is_some_and(|(listed, _)| listed == name));
        let number = |item: &Item| item.listed().map_or(0.0, |(_, version)| version.number());
        found.sort_by(|a, b| number(b).total_cmp(&number(a)));
        Ok(found)
    }

    async fn picture(&mut self, name: &str) -> Result<Item, Error> {
        let address = self.file(Kind::Picture, name, None);
        let response = self.0.ask(Method::GET, &address, |request| request).await?;
        Ok(response.json().await?)
    }

    /// What is in a file. It is somewhere that lets anyone with the address in, so no login goes
    /// with it.
    async fn text(&self, item: &Item) -> Result<String, Error> {
        let address = item.download.as_ref().ok_or(Error::NotFound)?;
        let request = self.0.cloud.accounts.http.get(address).timeout(PATIENCE);
        Ok(account::answer(request.send().await?)?.text().await?)
    }

    /// The quiz or report in a file, and the version that is.
    async fn saved(&self, item: &Item) -> Result<(String, Version), Error> {
        let text = self.text(item).await?;
        let saved: Saved = serde_json::from_str(&text).map_err(|_| Error::Damaged)?;
        let version = Version {
            version_id: saved.version_id,
            last_edited: saved.last_edited,
        };
        Ok((saved.content.get().to_owned(), version))
    }

    /// Puts something in a file, unless that is no longer what it was.
    async fn put(&mut self, address: &str, text: String, was: Option<&str>) -> Result<Item, Error> {
        let text = bytes::Bytes::from(text);
        let response = self.0.ask(Method::PUT, address, |request| {
            let request = request.header(header::CONTENT_TYPE, "application/json");
            let request = match was {
                Some(tag) => request.header(header::IF_MATCH, tag),
                None => request.query(&[("@microsoft.graph.conflictBehavior", "fail")]),
            };
            request.body(text.clone())
        });
        Ok(response.await?.json().await?)
    }
}

impl Storage for Drive<'_> {
    async fn list(&mut self, kind: Kind) -> Result<Vec<(String, Version)>, Error> {
        let all = self.all(kind).await?;
        let listed = all.iter().filter_map(Item::listed);
        Ok(listed.map(|(name, version)| (name.to_owned(), version)).collect())
    }

    async fn read(&mut self, kind: Kind, name: &str) -> Result<(String, Version), Error> {
        if kind == Kind::Picture {
            let picture = self.picture(name).await?;
            return Ok((self.text(&picture).await?, Version::default()));
        }
        let files = self.named(kind, name).await?;
        self.saved(files.first().ok_or(Error::NotFound)?).await
    }

    async fn exists(&mut self, kind: Kind, name: &str) -> Result<bool, Error> {
        if kind != Kind::Picture {
            return Ok(!self.named(kind, name).await?.is_empty());
        }
        match self.picture(name).await {
            Ok(_) => Ok(true),
            Err(Error::NotFound) => Ok(false),
            Err(error) => Err(error),
        }
    }

    async fn create(&mut self, name: &str, upload: &Upload) -> Result<(), Error> {
        let address = format!("{}:/content", self.file(upload.kind, name, upload.version.as_ref()));
        let text = to_save(upload)?;
        let mut created = self.put(&address, text.clone(), None).await;
        if let Err(Error::NotFound) = created {
            // Microsoft makes this site's folder once it is asked about, and only then. The first
            // time it may say that it failed although it made it, so what counts is the next try.
            let folder = format!("{}/special/approot", self.0.cloud.api);
            let _ = self.0.ask(Method::GET, &folder, |request| request).await;
            created = self.put(&address, text, None).await;
        }
        match created {
            Ok(_) => Ok(()),
            // Another tab was quicker with the same picture
            Err(Error::AlreadyThere) if upload.kind == Kind::Picture => Ok(()),
            Err(error) => Err(error),
        }
    }

    async fn replace(&mut self, name: &str, upload: &Upload, replaces: Option<&str>) -> Result<(), Error> {
        let files = self.named(upload.kind, name).await?;
        let mut file = files.into_iter().next().ok_or(Error::NotFound)?;
        let (_, version) = self.saved(&file).await?;
        // It is there already if only the new name didn't come through the last time
        if upload.version.as_ref() != Some(&version) {
            version.require(replaces)?;
            let address = format!("{}/content", self.item(&file));
            file = self.put(&address, to_save(upload)?, Some(&file.tag)).await?;
        }
        let new_name = json!({ "name": file_name(name, upload.version.as_ref()) });
        let address = self.item(&file);
        let renamed = self.0.ask(Method::PATCH, &address, |request| {
            request.header(header::IF_MATCH, &file.tag).json(&new_name)
        });
        match renamed.await {
            // Whoever put an even newer version there gives it the name of that
            Ok(_) | Err(Error::Changed) => Ok(()),
            Err(error) => Err(error),
        }
    }

    async fn delete(&mut self, kind: Kind, name: &str, replaces: Option<&str>) -> Result<(), Error> {
        let files = self.named(kind, name).await?;
        let newest = files.first().ok_or(Error::NotFound)?;
        if replaces.is_some() {
            self.saved(newest).await?.1.require(replaces)?;
        }
        for file in &files {
            let address = self.item(file);
            match self.0.ask(Method::DELETE, &address, |request| request).await {
                // Someone else was quicker
                Ok(_) | Err(Error::NotFound) => {}
                Err(error) => return Err(error),
            }
        }
        Ok(())
    }
}
