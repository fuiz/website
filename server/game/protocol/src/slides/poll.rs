//! Some choices, none of them wrong.

use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_with::DurationMilliSeconds;

use super::{Asked, Question};
use crate::content::{Media, TextOrMedia, known_media};

/// Lifecycle phases for a poll slide.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[repr(u8)]
pub enum Phase {
    /// Initial state before the slide has started.
    #[default]
    Unstarted,
    /// Displaying the question without the options.
    Question,
    /// Showing the options and accepting votes.
    Answers,
    /// Displaying how the votes fell.
    AnswersResults,
}

/// Aggregated results for a poll slide.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(rename = "PollResults"))]
pub struct Results {
    /// One count per option, aligned with the configured order.
    pub counts: Vec<usize>,
    /// Number of players who voted.
    pub total_count: usize,
}

/// Messages sent to listeners to update their pre-existing poll state.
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
    },
    /// Announces the question without the options
    QuestionAnnouncement(Question<S>),
    /// Reveals the options and opens voting
    AnswersAnnouncement {
        /// Time before voting closes, or `None` for host-paced
        #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
        duration: Option<Duration>,
        /// The options players vote between
        answers: Vec<TextOrMedia<S>>,
    },
    /// (HOST ONLY) Reports the number of players who have voted
    AnswersCount(usize),
    /// Shows how the votes fell
    AnswersResults {
        /// The options players voted between
        answers: Vec<TextOrMedia<S>>,
        /// Aggregated votes
        results: Results,
    },
}

/// Messages sent to listeners who lack pre-existing poll state.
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
    },
    /// Synchronizes the question announcement phase
    QuestionAnnouncement(Question<S>),
    /// Synchronizes the voting phase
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
        /// Remaining voting time, or `None` for host-paced
        #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
        duration: Option<Duration>,
        /// The options players vote between
        answers: Vec<TextOrMedia<S>>,
        /// Number of players who have already voted
        #[serde(default)]
        answered_count: usize,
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
        /// The options players voted between
        answers: Vec<TextOrMedia<S>>,
        /// Aggregated votes
        results: Results,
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
            } => Self::SlideAnnouncement {
                index,
                count,
                points_awarded,
                duration,
            },
            UpdateMessage::QuestionAnnouncement(question) => Self::QuestionAnnouncement(question),
            UpdateMessage::AnswersAnnouncement { duration, answers } => {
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
                    answers,
                    answered_count: 0,
                }
            }
            UpdateMessage::AnswersCount(answers) => before?.with_answers(answers),
            UpdateMessage::AnswersResults { answers, results } => {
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
                    answers,
                    results,
                }
            }
        })
    }
}
