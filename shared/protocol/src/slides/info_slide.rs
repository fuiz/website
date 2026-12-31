//! Something to read.

use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_with::DurationMilliSeconds;

use crate::content::{Media, known_media};

/// Lifecycle phases for an info slide.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[repr(u8)]
pub enum Phase {
    /// Initial state before the slide has been shown.
    #[default]
    Unstarted,
    /// The slide is on screen. Terminal: the next step leaves the slide.
    Content,
}

/// Messages sent to listeners to update their pre-existing info-slide state.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub enum UpdateMessage<S> {
    /// Puts the slide on screen
    ContentAnnouncement {
        /// Index of the current slide (0-based)
        index: usize,
        /// Total number of slides in the game
        count: usize,
        /// The heading shown at the top of the slide
        title: S,
        /// Body copy shown under the heading
        body: Option<S>,
        /// Accompanying media
        #[serde(deserialize_with = "known_media")]
        media: Option<Media<S>>,
        /// Time before the game moves on, or `None` for host-paced
        #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
        duration: Option<Duration>,
    },
}

/// Messages sent to listeners who lack pre-existing info-slide state.
///
/// See [`UpdateMessage`] for an explanation of these fields.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub enum SyncMessage<S> {
    /// Synchronizes the on-screen slide
    ContentAnnouncement {
        /// Index of the current slide
        index: usize,
        /// Total number of slides in the game
        count: usize,
        /// The heading shown at the top of the slide
        title: S,
        /// Body copy shown under the heading
        body: Option<S>,
        /// Accompanying media
        #[serde(deserialize_with = "known_media")]
        media: Option<Media<S>>,
        /// Remaining time before the game moves on, or `None` for host-paced
        #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
        duration: Option<Duration>,
    },
}

impl<S> SyncMessage<S> {
    /// The part the slide is at.
    pub fn phase(&self) -> Phase {
        let Self::ContentAnnouncement { .. } = self;
        Phase::Content
    }

    /// The slide's place in the quiz, and how many slides that has.
    pub(super) fn place(&self) -> (usize, usize) {
        let Self::ContentAnnouncement { index, count, .. } = self;
        (*index, *count)
    }

    /// How long this part takes, unless that is up to the host.
    pub(super) fn duration(&self) -> Option<Duration> {
        let Self::ContentAnnouncement { duration, .. } = self;
        *duration
    }

    /// There is nothing to answer.
    #[expect(clippy::unused_self, reason = "the other kinds have to look")]
    pub(super) fn is_open(&self) -> bool {
        false
    }

    /// So there are no results either.
    #[expect(clippy::unused_self, reason = "the other kinds have to look")]
    pub(super) fn has_results(&self) -> bool {
        false
    }

    /// What is up after an update, which always has everything.
    #[expect(clippy::unnecessary_wraps, reason = "the other kinds can have nothing")]
    pub(super) fn after(_: Option<Self>, update: UpdateMessage<S>) -> Option<Self> {
        let UpdateMessage::ContentAnnouncement {
            index,
            count,
            title,
            body,
            media,
            duration,
        } = update;
        Some(Self::ContentAnnouncement {
            index,
            count,
            title,
            body,
            media,
            duration,
        })
    }
}
