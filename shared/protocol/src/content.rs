//! Pictures and words, wherever they are shown.

use serde::{Deserialize, Deserializer, Serialize, de::IgnoredAny};

/// Something to look at.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(concrete(S = String)))]
pub enum Media<S> {
    /// A picture
    Image(Image<S>),
}

/// Where a picture is.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(concrete(S = String)))]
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

impl<S> Media<S> {
    /// What it shows, for whoever can't see it. Empty where nobody wrote that.
    pub fn alt(&self) -> &S {
        let Self::Image(Image::Corkboard { alt, .. } | Image::Url { alt, .. } | Image::Base64 { alt, .. }) = self;
        alt
    }
}

impl Media<String> {
    /// The same, borrowed.
    pub fn as_deref(&self) -> Media<&str> {
        let Self::Image(image) = self;
        Media::Image(match image {
            Image::Corkboard { id, alt } => Image::Corkboard { id, alt },
            Image::Url { url, alt } => Image::Url { url, alt },
            Image::Base64 { data, alt } => Image::Base64 { data, alt },
        })
    }
}

/// Something to pick.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(concrete(S = String)))]
pub enum TextOrMedia<S> {
    /// A picture
    Media(Media<S>),
    /// Words
    Text(S),
}

impl TextOrMedia<String> {
    /// The same, borrowed.
    pub fn as_deref(&self) -> TextOrMedia<&str> {
        match self {
            Self::Media(media) => TextOrMedia::Media(media.as_deref()),
            Self::Text(text) => TextOrMedia::Text(text),
        }
    }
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
