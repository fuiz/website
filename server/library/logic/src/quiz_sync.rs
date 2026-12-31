//! Takes one quiz over from the repository, with its pictures.

use std::collections::{BTreeSet, HashMap};

use bytes::Bytes;
use futures_util::{StreamExt, TryStreamExt, stream};
use serde::Deserialize;
use serde_json::{Value as Json, json};
use sha1::{Digest, Sha1};

use crate::{
    Broken, Host, Statement, Value,
    content::{self, Picture},
    images,
    paths::id_of,
    sync::Error,
};

/// How many pictures of a quiz are copied at once.
const PICTURES_AT_ONCE: usize = 6;

/// A picture up to this size is shown on tiles as it is. A smaller version would hardly be smaller.
const SMALL: usize = 200 * 1024;

/// What a smaller version is called. Pictures of quizzes are named by what is in them, so none has
/// this name.
const THUMBNAIL: &str = "_thumbnail";

/// Where the files of a quiz are read from.
pub(crate) trait Files {
    /// Nothing for a file that isn't there.
    async fn read(&self, path: &str) -> Result<Option<Bytes>, Error>;
}

/// The version of a quiz in the repository.
#[derive(Debug, Clone, Default)]
pub(crate) struct Version {
    pub commit: Option<String>,
    /// The hash of its directory
    pub tree: Option<String>,
    /// When it was first published
    pub published: String,
    pub updated: String,
}

/// What the library knows of a quiz it has already.
#[derive(Debug, Clone, Deserialize)]
pub(crate) struct Known {
    pub path: Option<String>,
    pub updated_at: String,
    pub git_commit_sha: Option<String>,
    pub git_tree_sha: Option<String>,
}

pub(crate) async fn known(host: &impl Host, id: &str) -> Result<Option<Known>, Broken> {
    let sql = "SELECT path, updated_at, git_commit_sha, git_tree_sha FROM fuizzes WHERE id = ?";
    Ok(host.rows(Statement::new(sql, [id.into()])).await?.pop())
}

/// A `config.toml`.
#[derive(Deserialize)]
struct Config {
    author: String,
    language: String,
    #[serde(default)]
    subjects: Vec<String>,
    #[serde(default)]
    grades: Vec<String>,
    #[serde(default)]
    keywords: Vec<String>,
    /// Whatever these are, a quiz isn't left out for them
    sources: Option<Json>,
    license: Option<Json>,
    cover: Option<Json>,
    generated: Option<Json>,
    config: Json,
}

/// Some words, unless there are none, and not too many of them.
fn words(value: Option<&Json>, longest: usize) -> Option<String> {
    let words = value?.as_str()?.trim();
    (!words.is_empty()).then(|| words.chars().take(longest).collect())
}

/// Where the questions are from. Only links to the web are kept.
fn sources(value: Option<&Json>) -> Option<Vec<Json>> {
    let sources = value?.as_array()?.iter().filter_map(|source| {
        let mut kept = json!({ "title": words(source.get("title"), 300)? });
        let url = words(source.get("url"), 500);
        let url = url.filter(|url| url.starts_with("https://") || url.starts_with("http://"));
        let others = [
            ("url", url),
            ("license", words(source.get("license"), 60)),
            ("author", words(source.get("author"), 200)),
        ];
        for (name, value) in others {
            if let Some(value) = value {
                kept[name] = value.into();
            }
        }
        Some(kept)
    });
    let sources: Vec<_> = sources.take(50).collect();
    (!sources.is_empty()).then_some(sources)
}

/// The picture for tiles.
enum Cover {
    /// None was chosen, so it is the first picture there is
    First,
    Chosen(Picture),
    /// There shouldn't be one
    Nothing,
}

impl Cover {
    /// `cover = { url = "abc.webp", alt = "..." }`, or `cover = false`
    fn read(value: Option<&Json>) -> Self {
        if value == Some(&Json::Bool(false)) {
            return Self::Nothing;
        }
        let chosen = value.and_then(|value| {
            Some(Picture {
                file: words(value.get("url"), 200)?,
                alt: words(value.get("alt"), 300).unwrap_or_default(),
            })
        });
        chosen.map_or(Self::First, Self::Chosen)
    }
}

/// The copy there is of a picture, if its name says that it is still the right one: those of
/// generated quizzes are named by the SHA-1 of what is in them.
async fn kept(host: &impl Host, key: &str, file: &str) -> Result<Option<Bytes>, Broken> {
    let name = file.split('.').next().unwrap_or_default();
    if name.len() != 40 || !name.bytes().all(|byte| byte.is_ascii_hexdigit()) {
        return Ok(None);
    }
    let Some(stored) = host.file(key).await? else {
        return Ok(None);
    };
    let bytes = stored.whole().await.map_err(Broken::new)?;
    let hash = Bytes::copy_from_slice(&Sha1::digest(&bytes));
    Ok((format!("{hash:x}") == name).then_some(bytes))
}

/// Copies a picture. Nothing for one that isn't there or can't be shown.
async fn copy(
    host: &impl Host,
    files: &impl Files,
    directory: &str,
    file: &str,
) -> Result<Option<(String, Bytes)>, Error> {
    let kind = images::content_type(file);
    let Some(key) = images::key(id_of(directory), file).filter(|_| kind != images::UNKNOWN) else {
        log::warn!("{directory} has a picture that can't be shown: {file}");
        return Ok(None);
    };
    let bytes = if let Some(bytes) = kept(host, &key, file).await? {
        bytes
    } else {
        let Some(bytes) = files.read(&format!("{directory}/{file}")).await? else {
            log::warn!("{directory} has no {file}");
            return Ok(None);
        };
        host.store(&key, bytes.clone(), kind).await?;
        bytes
    };
    Ok(Some((file.to_owned(), bytes)))
}

/// The file to show on tiles. It is the picture itself, or a smaller version made of it.
async fn thumbnail(host: &impl Host, id: &str, file: &str, bytes: &Bytes) -> Result<Option<String>, Broken> {
    let shows_everywhere = ["image/webp", "image/avif", "image/jpeg", "image/png"];
    if bytes.len() <= SMALL && shows_everywhere.contains(&images::content_type(file)) {
        return Ok(Some(file.to_owned()));
    }
    let Some(small) = host.thumbnail(bytes.clone()).await else {
        return Ok(None);
    };
    // A small AVIF stays one, and all else is made a PNG
    let ending = if small.starts_with(b"\x89PNG") { "png" } else { "avif" };
    let file = format!("{THUMBNAIL}.{ending}");
    let key = format!("{}{file}", images::keys_of(id));
    host.store(&key, small, images::content_type(&file)).await?;
    Ok(Some(file))
}

/// Removes the pictures of a quiz, other than those it has now.
async fn remove_pictures(host: &impl Host, id: &str, except: &BTreeSet<String>) -> Result<(), Broken> {
    let start = images::keys_of(id);
    for key in host.files(&start).await? {
        if !except.contains(&key[start.len()..]) {
            host.remove(&key).await?;
        }
    }
    Ok(())
}

/// Takes a quiz out of the library.
pub(crate) async fn remove(host: &impl Host, id: &str) -> Result<(), Broken> {
    host.run(vec![Statement::new("DELETE FROM fuizzes WHERE id = ?", [id.into()])])
        .await?;
    host.remove(id).await?;
    remove_pictures(host, id, &BTreeSet::new()).await
}

/// Puts a quiz into the library, in place of an earlier version of it. That one stays until
/// everything else is done, so that it is still there if something goes wrong.
pub(crate) async fn put(
    host: &impl Host,
    files: &impl Files,
    directory: &str,
    config: &str,
    version: &Version,
) -> Result<(), Error> {
    let id = id_of(directory);
    let mut config: Config = toml::from_str(config)?;
    let title = config.config.get("title").and_then(Json::as_str);
    let title = title.ok_or(Error::Odd("it has no title"))?.to_owned();
    let slides = config.config.get("slides").and_then(Json::as_array);
    let slides = slides.ok_or(Error::Odd("it has no slides"))?.len();

    let cover = Cover::read(config.cover.as_ref());
    let mut wanted = content::pictures(&config.config);
    if let Cover::Chosen(cover) = &cover {
        wanted.insert(cover.file.clone());
    }
    let copies = stream::iter(&wanted).map(|file| copy(host, files, directory, file));
    let copies = copies.buffer_unordered(PICTURES_AT_ONCE);
    let copies: Vec<_> = copies.try_collect().await?;
    let copies: HashMap<String, Bytes> = copies.into_iter().flatten().collect();

    let first = || {
        let mut pictures = content::slide_pictures(&config.config).into_iter();
        pictures.find(|picture| copies.contains_key(&picture.file))
    };
    let cover = match cover {
        Cover::Chosen(cover) if copies.contains_key(&cover.file) => Some(cover),
        Cover::First | Cover::Chosen(_) => first(),
        Cover::Nothing => None,
    };
    let mut thumbnail_file = None;
    if let Some(Picture { file, .. }) = &cover {
        thumbnail_file = thumbnail(host, id, file, &copies[file]).await?;
    }
    let alt = cover.map(|cover| cover.alt);
    let alt = alt.filter(|alt| !alt.is_empty() && thumbnail_file.is_some());

    content::place_pictures(&mut config.config, |file| {
        let is_there = copies.contains_key(file);
        is_there.then(|| images::address(id, file, version.commit.as_deref()))
    });
    let license = words(config.license.as_ref(), 60);
    let generated = config.generated == Some(Json::Bool(true));
    let mut questions = json!({
        "config": config.config,
        "author": config.author,
        "language": config.language,
        "subjects": config.subjects,
        "grades": config.grades,
        "keywords": config.keywords,
        "generated": generated,
    });
    if let Some(sources) = sources(config.sources.as_ref()) {
        questions["sources"] = sources.into();
    }
    if let Some(license) = &license {
        questions["license"] = license.as_str().into();
    }
    host.store(id, questions.to_string().into(), "application/json").await?;

    let mut now: BTreeSet<String> = copies.into_keys().collect();
    now.extend(thumbnail_file.clone());
    remove_pictures(host, id, &now).await?;

    let list = |list: &[String]| (!list.is_empty()).then(|| json!(list).to_string());
    let columns: [(&str, Value); 17] = [
        ("id", id.into()),
        ("storage_id", id.into()),
        ("path", directory.into()),
        ("title", title.into()),
        ("author", config.author.as_str().into()),
        ("language", config.language.as_str().into()),
        ("subjects", list(&config.subjects).into()),
        ("grades", list(&config.grades).into()),
        ("keywords", list(&config.keywords).into()),
        ("slides_count", u32::try_from(slides).unwrap_or(u32::MAX).into()),
        ("thumbnail_file", thumbnail_file.into()),
        ("thumbnail_alt", alt.into()),
        ("license", license.into()),
        ("generated", u32::from(generated).into()),
        ("git_commit_sha", version.commit.clone().into()),
        ("git_tree_sha", version.tree.clone().into()),
        ("updated_at", version.updated.clone().into()),
    ];
    // An earlier version keeps its row, with when it was published and how often it was played
    let names = columns.each_ref().map(|(name, _)| *name);
    let sql = format!(
        "INSERT INTO fuizzes ({}, published_at) VALUES ({}?) ON CONFLICT (id) DO UPDATE SET {}",
        names.join(", "),
        "?, ".repeat(names.len()),
        names[1..]
            .iter()
            .map(|name| format!("{name} = excluded.{name}"))
            .collect::<Vec<_>>()
            .join(", "),
    );
    let values = columns.into_iter().map(|(_, value)| value);
    let values = values.chain([version.published.clone().into()]);
    host.run(vec![Statement::new(sql, values)]).await?;
    Ok(())
}
