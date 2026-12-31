//! Words of the players' own.

use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_with::DurationMilliSeconds;

use super::{Asked, Question};
use crate::content::{Media, known_media};

/// Which flavour of free-text collection this slide runs.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(rename = "FreeTextMode"))]
pub enum Mode {
    /// Short entries piled into a word cloud, matched case-insensitively.
    #[default]
    WordCloud,
    /// Longer responses listed verbatim.
    OpenEnded,
}

/// Lifecycle phases for a free-text slide.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[repr(u8)]
pub enum Phase {
    /// Initial state before the slide has started.
    #[default]
    Unstarted,
    /// Displaying the question without the input.
    Question,
    /// Accepting entries from players.
    Answers,
    /// Displaying the collected entries.
    AnswersResults,
}

/// One collected entry and how many players said it.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(rename = "FreeTextEntry"))]
pub struct EntryCount {
    /// The entry as it will be displayed.
    pub text: String,
    /// How many players submitted it.
    pub count: usize,
}

/// Aggregated results for a free-text slide.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(rename = "FreeTextResults"))]
pub struct Results {
    /// Distinct entries, most frequent first.
    pub entries: Vec<EntryCount>,
    /// Total number of entries submitted, before deduplication.
    pub total_entries: usize,
    /// Number of players who submitted at least one entry.
    pub total_count: usize,
}

/// Messages sent to listeners to update their pre-existing free-text state.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub enum UpdateMessage<S> {
    /// Announces the upcoming question's type and scoring (the `Unstarted` phase).
    SlideAnnouncement {
        /// Index of the current slide (0-based)
        index: usize,
        /// Total number of slides in the game
        count: usize,
        /// Points awarded (zero for opinion slides)
        points_awarded: u64,
        /// Duration of the intro, or `None` for host-paced
        #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
        duration: Option<Duration>,
        /// Which flavour of collection is coming up
        mode: Mode,
    },
    /// Announces the question without the input
    QuestionAnnouncement(Question<S>),
    /// Opens the submission window
    AnswersAnnouncement {
        /// Time before submission closes, or `None` for host-paced
        #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
        duration: Option<Duration>,
        /// Which flavour of collection this is
        mode: Mode,
        /// How many entries a single player may submit
        max_entries: usize,
        /// Maximum length of a single entry
        max_entry_length: usize,
    },
    /// (HOST ONLY) Reports the number of players who have submitted
    AnswersCount(usize),
    /// Shows the collected entries
    AnswersResults {
        /// Which flavour of collection this was
        mode: Mode,
        /// Every distinct entry, for the host's screen. Absent for everyone
        /// else, who are shown only that their own answer was recorded.
        results: Option<Results>,
    },
}

/// Messages sent to listeners who lack pre-existing free-text state.
///
/// See [`UpdateMessage`] for an explanation of these fields.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub enum SyncMessage<S> {
    /// Synchronizes the slide-announcement intro phase (`Unstarted`)
    SlideAnnouncement {
        /// Index of the current slide
        index: usize,
        /// Total number of slides in the game
        count: usize,
        /// Points awarded (zero for opinion slides)
        points_awarded: u64,
        /// Remaining intro time, or `None` for host-paced
        #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
        duration: Option<Duration>,
        /// Which flavour of collection is coming up
        mode: Mode,
    },
    /// Synchronizes the question announcement phase
    QuestionAnnouncement(Question<S>),
    /// Synchronizes the submission phase
    AnswersAnnouncement {
        /// Index of the current slide
        index: usize,
        /// Total number of slides in the game
        count: usize,
        /// The question text being asked
        question: S,
        /// Optional media content accompanying the question
        #[serde(deserialize_with = "known_media")]
        media: Option<Media<S>>,
        /// Remaining submission time, or `None` for host-paced
        #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
        duration: Option<Duration>,
        /// Which flavour of collection this is
        mode: Mode,
        /// How many entries a single player may submit
        max_entries: usize,
        /// Maximum length of a single entry
        max_entry_length: usize,
        /// Number of players who have already submitted
        #[serde(default)]
        answered_count: usize,
        /// (PLAYER ONLY): what this player has put in, absent until they have
        #[serde(skip_serializing_if = "Option::is_none")]
        own_entries: Option<Vec<S>>,
    },
    /// Synchronizes the results phase
    AnswersResults {
        /// Index of the current slide
        index: usize,
        /// Total number of slides in the game
        count: usize,
        /// The question text that was asked
        question: S,
        /// Optional media content that accompanied the question
        #[serde(deserialize_with = "known_media")]
        media: Option<Media<S>>,
        /// Which flavour of collection this was
        mode: Mode,
        /// Every distinct entry, for the host's screen. Absent for everyone
        /// else, who are shown only that their own answer was recorded.
        results: Option<Results>,
    },
}

usual_phases!();

impl<S> SyncMessage<S> {
    /// What is up after an update to `before`.
    pub(super) fn after(before: Option<Self>, update: UpdateMessage<S>) -> Option<Self> {
        Some(match update {
            UpdateMessage::SlideAnnouncement {
                index,
                count,
                points_awarded,
                duration,
                mode,
            } => Self::SlideAnnouncement {
                index,
                count,
                points_awarded,
                duration,
                mode,
            },
            UpdateMessage::QuestionAnnouncement(question) => Self::QuestionAnnouncement(question),
            UpdateMessage::AnswersAnnouncement {
                duration,
                mode,
                max_entries,
                max_entry_length,
            } => {
                let Asked {
                    index,
                    count,
                    question,
                    media,
                } = before?.asked()?;
                Self::AnswersAnnouncement {
                    index,
                    count,
                    question,
                    media,
                    duration,
                    mode,
                    max_entries,
                    max_entry_length,
                    own_entries: None,
                    answered_count: 0,
                }
            }
            UpdateMessage::AnswersCount(answers) => before?.with_answers(answers),
            UpdateMessage::AnswersResults { mode, results } => {
                let Asked {
                    index,
                    count,
                    question,
                    media,
                } = before?.asked()?;
                Self::AnswersResults {
                    index,
                    count,
                    question,
                    media,
                    mode,
                    results,
                }
            }
        })
    }
}
