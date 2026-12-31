//! A number on a line.

use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_with::DurationMilliSeconds;

use super::{Asked, Question};
use crate::content::{Media, known_media};

/// The numbers a slider can be put on.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(rename = "SliderRange"))]
pub struct Range {
    /// The lowest one
    pub min: f64,
    /// The highest one, unless the steps skip it
    pub max: f64,
    /// How far they are apart
    pub step: f64,
}

impl Default for Range {
    /// 0 to 100, by ones.
    fn default() -> Self {
        Self {
            min: 0.0,
            max: 100.0,
            step: 1.0,
        }
    }
}

/// Lifecycle phases for a slider slide.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[repr(u8)]
pub enum Phase {
    /// Initial state before the slide has started.
    #[default]
    Unstarted,
    /// Displaying the question without the slider.
    Question,
    /// Showing the slider and accepting player values.
    Answers,
    /// Displaying the correct value and the distribution of guesses.
    AnswersResults,
}

/// How many players landed on a given slider value.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(rename = "SliderValueCount"))]
pub struct ValueCount {
    /// The value players landed on.
    pub value: f64,
    /// How many players chose it.
    pub count: usize,
}

/// Aggregated results for a slider slide.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(rename = "SliderResults"))]
pub struct Results {
    /// One entry per distinct submitted value, ascending.
    pub distribution: Vec<ValueCount>,
    /// Mean of all submitted values, or `None` when nobody answered.
    pub average: Option<f64>,
    /// Number of players whose value fell within `tolerance`.
    pub correct_count: usize,
    /// Number of players who answered at all.
    pub total_count: usize,
}

/// Messages sent to listeners to update their pre-existing slider state.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub enum UpdateMessage<S> {
    /// Announces the upcoming question's type and scoring (the `Unstarted` phase).
    SlideAnnouncement {
        /// Index of the current slide (0-based)
        index: usize,
        /// Total number of slides in the game
        count: usize,
        /// Maximum points awarded for a correct answer
        points_awarded: u64,
        /// Duration of the intro, or `None` for host-paced
        #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
        duration: Option<Duration>,
    },
    /// Announces the question without the slider
    QuestionAnnouncement(Question<S>),
    /// Reveals the slider and opens the answering window
    AnswersAnnouncement {
        /// Time before the answering window closes, or `None` for host-paced
        #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
        duration: Option<Duration>,
        /// The span the slider covers
        range: Range,
        /// Unit displayed next to the value
        unit: Option<S>,
    },
    /// (HOST ONLY) Reports the number of players who have submitted values
    AnswersCount(usize),
    /// Shows the correct value alongside the distribution of guesses
    AnswersResults {
        /// The span the slider covered
        range: Range,
        /// Unit displayed next to the value
        unit: Option<S>,
        /// The value that earned points
        correct: f64,
        /// How far from `correct` still counted as correct
        tolerance: f64,
        /// Aggregated player values
        results: Results,
        /// Why the right answer is right, absent when the host wrote nothing
        #[serde(skip_serializing_if = "Option::is_none")]
        explanation: Option<S>,
    },
}

/// Messages sent to listeners who lack pre-existing slider state.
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
        /// Maximum points awarded for a correct answer
        points_awarded: u64,
        /// Remaining intro time, or `None` for host-paced
        #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
        duration: Option<Duration>,
    },
    /// Synchronizes the question announcement phase
    QuestionAnnouncement(Question<S>),
    /// Synchronizes the answering phase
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
        /// Remaining answering time, or `None` for host-paced
        #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
        duration: Option<Duration>,
        /// The span the slider covers
        range: Range,
        /// Unit displayed next to the value
        unit: Option<S>,
        /// Number of players who have already answered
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
        /// The span the slider covered
        range: Range,
        /// Unit displayed next to the value
        unit: Option<S>,
        /// The value that earned points
        correct: f64,
        /// How far from `correct` still counted as correct
        tolerance: f64,
        /// Aggregated player values
        results: Results,
        /// Why the right answer is right, absent when the host wrote nothing
        #[serde(skip_serializing_if = "Option::is_none")]
        explanation: Option<S>,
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
            UpdateMessage::AnswersAnnouncement { duration, range, unit } => {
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
                    range,
                    unit,
                    answered_count: 0,
                }
            }
            UpdateMessage::AnswersCount(answers) => before?.with_answers(answers),
            UpdateMessage::AnswersResults {
                range,
                unit,
                correct,
                tolerance,
                results,
                explanation,
            } => {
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
                    range,
                    unit,
                    correct,
                    tolerance,
                    results,
                    explanation,
                }
            }
        })
    }
}
