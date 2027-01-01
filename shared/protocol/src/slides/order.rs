//! Things to put in order.

use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_with::DurationMilliSeconds;

use super::{Asked, Question};
use crate::content::{Media, known_media};

/// What the two ends of an order stand for, such as "Smallest" and "Largest".
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(concrete(S = String), optional_fields = nullable))]
pub struct AxisLabels<S> {
    /// The end where the first item goes
    pub from: Option<S>,
    /// The other one
    pub to: Option<S>,
}

impl AxisLabels<String> {
    /// The same, borrowed.
    pub fn as_deref(&self) -> AxisLabels<&str> {
        AxisLabels {
            from: self.from.as_deref(),
            to: self.to.as_deref(),
        }
    }
}

/// Lifecycle phases for an order slide.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[repr(u8)]
pub enum Phase {
    /// Initial state before the slide has started.
    #[default]
    Unstarted,
    /// Displaying the question without items to order.
    Question,
    /// Showing shuffled items and accepting player arrangements.
    Answers,
    /// Displaying results with the correct order and statistics.
    AnswersResults,
}

/// Messages sent to the listeners to update their pre-existing state with the slide state
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub enum UpdateMessage<S> {
    /// Announces the upcoming question's type and scoring before the question
    /// itself is shown (the `Unstarted` phase). Players see an intro animation.
    SlideAnnouncement {
        /// Index of the current slide (0-based)
        index: usize,
        /// Total number of slides in the game
        count: usize,
        /// Maximum points awarded for a correct answer
        points_awarded: u64,
        /// Duration of the intro before the question is shown, or `None` for
        /// host-paced (the host must advance manually)
        #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
        duration: Option<Duration>,
    },
    /// Announcement of the question without its answers
    QuestionAnnouncement(Question<S>),
    /// Announcement of the question with its answers
    AnswersAnnouncement {
        /// Labels for the axis
        axis_labels: AxisLabels<S>,
        /// Answers in a shuffled order
        answers: Vec<S>,
        /// Time where players can answer the question, or `None` for host-paced
        #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
        duration: Option<Duration>,
    },
    /// (HOST ONLY): Number of players who answered the question
    AnswersCount(usize),
    /// Results of the game including correct answers and statistics of how many they got chosen
    AnswersResults {
        /// Correct answers
        answers: Vec<S>,
        /// Statistics of how many players got it right and wrong
        results: (usize, usize),
        /// Why the right answer is right, absent when the host wrote nothing
        #[serde(skip_serializing_if = "Option::is_none")]
        explanation: Option<S>,
    },
}

/// Messages sent to the listeners who lack preexisting state to synchronize their state.
///
/// See [`UpdateMessage`] for explaination of these fields.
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
        /// Duration of the intro before the question is shown, or `None` for
        /// host-paced
        #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
        duration: Option<Duration>,
    },
    /// Announcement of the question without its answers
    QuestionAnnouncement(Question<S>),
    /// Announcement of the question with its answers
    AnswersAnnouncement {
        /// Index of the current slide
        index: usize,
        /// Total number of slides in the game
        count: usize,
        /// The question text being asked
        question: S,
        /// Labels for the ordering axis
        axis_labels: AxisLabels<S>,
        /// Optional media content accompanying the question
        #[serde(deserialize_with = "known_media")]
        media: Option<Media<S>>,
        /// Items to be ordered in shuffled arrangement
        answers: Vec<S>,
        /// Time where players can answer the question, or `None` for host-paced
        #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
        duration: Option<Duration>,
        /// Number of players who have answered so far
        #[serde(default)]
        answered_count: usize,
    },
    /// Results of the game including correct answers and statistics of how many they got chosen
    AnswersResults {
        /// Index of the current slide
        index: usize,
        /// Total number of slides in the game
        count: usize,
        /// The question text that was asked
        question: S,
        /// Labels for the ordering axis
        axis_labels: AxisLabels<S>,
        /// Optional media content that accompanied the question
        #[serde(deserialize_with = "known_media")]
        media: Option<Media<S>>,
        /// Items in the correct order
        answers: Vec<S>,
        /// Items in the order they were dealt, which is what the screens colour
        /// them by
        shown: Vec<S>,
        /// Statistics: (correct_count, incorrect_count)
        results: (usize, usize),
        /// Why the right answer is right, absent when the host wrote nothing
        #[serde(skip_serializing_if = "Option::is_none")]
        explanation: Option<S>,
    },
}

usual_phases!();

impl<S: Clone> SyncMessage<S> {
    /// What the ends stood for, and the order things were given in.
    fn as_shown(&self) -> Option<(AxisLabels<S>, Vec<S>)> {
        match self {
            Self::AnswersAnnouncement {
                axis_labels,
                answers: shown,
                ..
            }
            | Self::AnswersResults { axis_labels, shown, .. } => Some((axis_labels.clone(), shown.clone())),
            _ => None,
        }
    }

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
            UpdateMessage::AnswersAnnouncement {
                axis_labels,
                answers,
                duration,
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
                    axis_labels,
                    answers,
                    duration,
                    answered_count: 0,
                }
            }
            UpdateMessage::AnswersCount(answers) => before?.with_answers(answers),
            UpdateMessage::AnswersResults {
                answers,
                results,
                explanation,
            } => {
                // Only the results need to say again how it was shown to begin with.
                let before = before?;
                let (axis_labels, shown) = before.as_shown()?;
                let Asked {
                    index,
                    count,
                    question,
                    media,
                } = before.asked()?;
                Self::AnswersResults {
                    index,
                    count,
                    question,
                    media,
                    axis_labels,
                    answers,
                    shown,
                    results,
                    explanation,
                }
            }
        })
    }
}
