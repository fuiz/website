//! Pictures and words, wherever they are shown.

use serde::{Deserialize, Deserializer, Serialize, de::IgnoredAny};

/// Something to look at.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub enum Media<S> {
    /// A picture
    Image(Image<S>),
}

/// Where a picture is.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub enum Image<S> {
    /// On the server that keeps the pictures of games
    Corkboard {
        /// What it is called there
        id: S,
        /// What it shows, for whoever can't see it
        alt: S,
    },
    /// Elsewhere on the internet. Only in a quiz someone goes through alone: before a game, it is
    /// put on that server.
    Url {
        /// Its address
        url: S,
        /// What it shows, for whoever can't see it
        alt: S,
    },
    /// Right here. Like the last, never in a game.
    Base64 {
        /// The picture itself, as a data URL
        data: S,
        /// What it shows, for whoever can't see it
        alt: S,
    },
}

/// Something to pick.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub enum TextOrMedia<S> {
    /// A picture
    Media(Media<S>),
    /// Words
    Text(S),
}

/// Reads media, or none if it is of a kind that is newer than this app. A question without its
/// picture is better than no question.
pub(crate) fn known_media<'de, D, S>(from: D) -> Result<Option<Media<S>>, D::Error>
where
    D: Deserializer<'de>,
    S: Deserialize<'de>,
{
    #[derive(Deserialize)]
    #[serde(untagged)]
    enum Known<S> {
        Yes(Media<S>),
        No(IgnoredAny),
    }
    Ok(match Option::deserialize(from)? {
        Some(Known::Yes(media)) => Some(media),
        Some(Known::No(_)) | None => None,
    })
}
