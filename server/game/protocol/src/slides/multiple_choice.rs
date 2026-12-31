//! Some choices, of which one or more are right.

use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_with::DurationMilliSeconds;

use super::{Asked, Question};
use crate::content::{Media, TextOrMedia, known_media};

/// Controls whether a multiple choice question accepts a single answer or multiple answers
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub enum AnswerMode {
    /// Players pick one answer; full time-based points if correct (default behavior)
    #[default]
    SingleAnswer,
    /// Players pick multiple answers; graduated scoring based on correct/wrong ratio
    MultipleAnswers,
}

/// Lifecycle phases for a multiple-choice slide.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[repr(u8)]
pub enum Phase {
    /// Initial state before the slide has started.
    #[default]
    Unstarted,
    /// Displaying the question without answer options.
    Question,
    /// Revealing answer options and accepting player selections.
    Answers,
    /// Displaying results with correct answers and statistics.
    AnswersResults,
}

/// Utility type for conditionally hiding content based on viewer permissions
///
/// This enum allows content to be visible to some participants (like hosts)
/// while being hidden from others (like players) until the appropriate time.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub enum PossiblyHidden<T> {
    /// Content is visible to the recipient
    Visible(T),
    /// Content is hidden from the recipient
    Hidden,
}

/// Contains correctness information and statistics for an answer choice
///
/// This struct is used in results display to show whether each answer
/// option was correct and how many players selected it.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct AnswerChoiceResult {
    /// Whether this answer choice was correct
    pub correct: bool,
    /// Number of players who selected this answer choice
    pub count: usize,
}

/// Update messages sent to participants during multiple choice questions
///
/// These messages inform participants about changes in the question state,
/// such as when new phases begin or when results become available.
/// They are sent to participants who already have some context about the slide.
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
        /// Whether the question accepts single or multiple answer selections
        answer_mode: AnswerMode,
    },
    /// Announces the question without revealing answer options
    QuestionAnnouncement(Question<S>),
    /// Announces the answer options for player selection
    AnswersAnnouncement {
        /// Duration before the answering phase ends, or `None` for host-paced
        #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
        duration: Option<Duration>,
        /// Answer options (may be hidden from some participants)
        answers: Vec<PossiblyHidden<TextOrMedia<S>>>,
        /// Whether the question accepts single or multiple answer selections
        answer_mode: AnswerMode,
    },
    /// (HOST ONLY) Reports the number of players who have submitted answers
    AnswersCount(usize),
    /// Shows the results with correct answers and response statistics
    AnswersResults {
        /// All answer options for the question
        answers: Vec<TextOrMedia<S>>,
        /// Results showing correctness and selection statistics
        results: Vec<AnswerChoiceResult>,
        /// Whether several could be picked
        #[serde(default)]
        answer_mode: AnswerMode,
        /// Why the right answer is right, absent when the host wrote nothing
        #[serde(skip_serializing_if = "Option::is_none")]
        explanation: Option<S>,
    },
}

/// Synchronization messages for participants joining during multiple choice questions
///
/// These messages provide complete state information to participants who
/// connect or reconnect during a question, allowing them to synchronize
/// their view with the current state. Similar to UpdateMessage but includes
/// additional context needed for synchronization.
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
        /// Whether the question accepts single or multiple answer selections
        answer_mode: AnswerMode,
    },
    /// Synchronizes the question announcement phase
    QuestionAnnouncement(Question<S>),
    /// Synchronizes the answer selection phase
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
        /// Remaining time before the answering phase ends, or `None` for host-paced
        #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
        duration: Option<Duration>,
        /// Answer options (may be hidden from some participants)
        answers: Vec<PossiblyHidden<TextOrMedia<S>>>,
        /// Number of players who have already answered
        #[serde(default)]
        answered_count: usize,
        /// Whether the question accepts single or multiple answer selections
        answer_mode: AnswerMode,
    },
    /// Results of the game including correct answers and statistics of how many they got chosen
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
        /// All answer options for the question
        answers: Vec<TextOrMedia<S>>,
        /// Results showing correctness and selection statistics
        results: Vec<AnswerChoiceResult>,
        /// Whether several could be picked
        #[serde(default)]
        answer_mode: AnswerMode,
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
                answer_mode,
            } => Self::SlideAnnouncement {
                index,
                count,
                points_awarded,
                duration,
                answer_mode,
            },
            UpdateMessage::QuestionAnnouncement(question) => Self::QuestionAnnouncement(question),
            UpdateMessage::AnswersAnnouncement {
                duration,
                answers,
                answer_mode,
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
                    answers,
                    answer_mode,
                    answered_count: 0,
                }
            }
            UpdateMessage::AnswersCount(answers) => before?.with_answers(answers),
            UpdateMessage::AnswersResults {
                answers,
                results,
                answer_mode,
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
                    answers,
                    results,
                    answer_mode,
                    explanation,
                }
            }
        })
    }
}
