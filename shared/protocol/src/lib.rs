//! What the game server and an app say to each other, as JSON.
//!
//! The server sends two kinds of messages. A [`SyncMessage`] has everything there is to a screen,
//! for someone who has just connected. An [`UpdateMessage`] has only what is new, for whoever was
//! there already. For slides, [`slides::SyncMessage::after`] says what one makes of the other.
//! An app answers with an [`IncomingMessage`].
//!
//! Text is an `S` everywhere: the server sends what it borrows from the game, as `&str`, and an
//! app keeps what it gets, as `String`.
//!
//! # Changing this
//!
//! Pages stay open for hours while the server is updated, so one often talks to a newer server
//! than it was built with, and for a moment to an older one. Both have to go on working:
//!
//! - A new field is an `Option`, or has a `#[serde(default)]`.
//! - What is sent already keeps its name and its meaning. A message with a value that isn't in
//!   an enum here can't be read at all, so to add one, first have apps cope with it.
//! - A message an app doesn't know is ignored, so a new one can't be all that tells it something
//!   it did know before.
//!
//! What can't be done that way takes a new major version, such as 2.0.0. An app compares that with
//! the [version](game::UpdateMessage::Version) the server says first, and may be one major version
//! ahead of it but never behind: whoever runs a server of their own updates it later than people
//! update their apps. So an app has to understand the last major version as well, and with a new one
//! the apps come out before the server does.
//!
//! `tests/` has messages from earlier versions, which all have to be understood still.

use serde::{Deserialize, Serialize};

mod content;
pub mod game;
mod incoming;
pub mod library;
pub mod slides;

pub use content::{Image, Media, TextOrMedia};
pub use incoming::*;

/// Everything there is to what is on screen, for someone who has just connected.
///
/// `Q` is the quiz and `O` how it is played, which come with the results. What is in those isn't
/// described here yet.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub enum SyncMessage<S, Q, O> {
    /// About the game around the slides
    Game(game::SyncMessage<S, Q, O>),
    /// About the slide that is up, under the name of its kind
    #[serde(untagged)]
    Slide(slides::SyncMessage<S>),
}

/// Something new, for everyone who was there already.
///
/// `Q` and `O` are the same as in [`SyncMessage`].
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub enum UpdateMessage<S, Q, O> {
    /// About the game around the slides
    Game(game::UpdateMessage<S, Q, O>),
    /// About the slide that is up, under the name of its kind
    #[serde(untagged)]
    Slide(slides::UpdateMessage<S>),
}

impl<S, Q, O> From<game::SyncMessage<S, Q, O>> for SyncMessage<S, Q, O> {
    fn from(message: game::SyncMessage<S, Q, O>) -> Self {
        Self::Game(message)
    }
}

impl<S, Q, O> From<game::UpdateMessage<S, Q, O>> for UpdateMessage<S, Q, O> {
    fn from(message: game::UpdateMessage<S, Q, O>) -> Self {
        Self::Game(message)
    }
}

impl<S, Q, O> From<slides::SyncMessage<S>> for SyncMessage<S, Q, O> {
    fn from(message: slides::SyncMessage<S>) -> Self {
        Self::Slide(message)
    }
}

impl<S, Q, O> From<slides::UpdateMessage<S>> for UpdateMessage<S, Q, O> {
    fn from(message: slides::UpdateMessage<S>) -> Self {
        Self::Slide(message)
    }
}
