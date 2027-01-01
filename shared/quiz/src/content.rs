//! Pictures and words, wherever they are shown.
//!
//! Messages have these too, in [`fuiz_protocol`], for any kind of text: the server sends what it
//! borrows from the quiz. A quiz and an app hold text of their own, so these are plain types that
//! every language has.

use fuiz_protocol as message;
use serde::{Deserialize, Serialize};

/// Something to look at.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub enum Media {
    /// A picture
    Image(Image),
}

/// Where a picture is.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub enum Image {
    /// On the server that keeps the pictures of games
    Corkboard {
        /// What it is called there
        id: String,
        /// What it shows, for whoever can't see it
        alt: String,
    },
    /// Elsewhere on the internet. Only in a quiz someone goes through alone: before a game, it is
    /// put on that server.
    Url {
        /// Its address
        url: String,
        /// What it shows, for whoever can't see it
        alt: String,
    },
    /// Right here. Like the last, never in a game.
    Base64 {
        /// The picture itself, as a data URL
        data: String,
        /// What it shows, for whoever can't see it
        alt: String,
    },
}

impl Media {
    /// What it shows, for whoever can't see it. Empty where nobody wrote that.
    pub fn alt(&self) -> &str {
        let Self::Image(Image::Corkboard { alt, .. } | Image::Url { alt, .. } | Image::Base64 { alt, .. }) = self;
        alt
    }

    /// The same as messages have it.
    pub fn to_message<'a, S: From<&'a str>>(&'a self) -> message::Media<S> {
        let Self::Image(image) = self;
        message::Media::Image(match image {
            Image::Corkboard { id, alt } => message::Image::Corkboard {
                id: id.as_str().into(),
                alt: alt.as_str().into(),
            },
            Image::Url { url, alt } => message::Image::Url {
                url: url.as_str().into(),
                alt: alt.as_str().into(),
            },
            Image::Base64 { data, alt } => message::Image::Base64 {
                data: data.as_str().into(),
                alt: alt.as_str().into(),
            },
        })
    }
}

impl From<message::Media<String>> for Media {
    fn from(message::Media::Image(image): message::Media<String>) -> Self {
        Self::Image(match image {
            message::Image::Corkboard { id, alt } => Image::Corkboard { id, alt },
            message::Image::Url { url, alt } => Image::Url { url, alt },
            message::Image::Base64 { data, alt } => Image::Base64 { data, alt },
        })
    }
}

/// Something to pick.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub enum TextOrMedia {
    /// A picture
    Media(Media),
    /// Words
    Text(String),
}

impl TextOrMedia {
    /// The same as messages have it.
    pub fn to_message<'a, S: From<&'a str>>(&'a self) -> message::TextOrMedia<S> {
        match self {
            Self::Media(media) => message::TextOrMedia::Media(media.to_message()),
            Self::Text(text) => message::TextOrMedia::Text(text.as_str().into()),
        }
    }
}

impl From<message::TextOrMedia<String>> for TextOrMedia {
    fn from(choice: message::TextOrMedia<String>) -> Self {
        match choice {
            message::TextOrMedia::Media(media) => Self::Media(media.into()),
            message::TextOrMedia::Text(text) => Self::Text(text),
        }
    }
}
