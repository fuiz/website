//! Links to a quiz that isn't published. Whoever has one gets the quiz, for a while.

use bytes::Bytes;
use uuid::Uuid;

use crate::{Broken, Host};

/// The largest quiz that can be shared, in bytes. Cloudflare keeps nothing larger.
pub(crate) const LARGEST: usize = 25 << 20;

/// How long a link works, in seconds.
const LASTS: u64 = 30 * 24 * 60 * 60;

/// Keeps a quiz, given as JSON. Nothing for what isn't one, as far as can be told; the page that
/// opens it looks more closely. Otherwise the id it is found by.
pub(crate) async fn share(host: &impl Host, quiz: &Bytes) -> Result<Option<String>, Broken> {
    #[derive(serde::Deserialize)]
    struct Shared {
        #[serde(rename = "title")]
        _title: String,
        #[serde(rename = "slides")]
        _slides: Vec<serde::de::IgnoredAny>,
    }

    let Ok(text) = std::str::from_utf8(quiz) else {
        return Ok(None);
    };
    if serde_json::from_str::<Shared>(text).is_err() {
        return Ok(None);
    }
    let id = uuid::Builder::from_random_bytes(server_common::random())
        .into_uuid()
        .to_string();
    host.keep_note(&id, text.to_owned(), LASTS).await?;
    Ok(Some(id))
}

/// The quiz with this id, as JSON.
pub(crate) async fn shared(host: &impl Host, id: &str) -> Result<Option<String>, Broken> {
    // Other things are written down in the same place, though none under an id
    match Uuid::try_parse(id) {
        Ok(id) => host.note(&id.to_string()).await,
        Err(_) => Ok(None),
    }
}
