//! An answer that is typed.

use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_with::DurationMilliSeconds;

use super::Asked;
use crate::content::{Media, known_media};

/// Lifecycle phases for a type-answer slide.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[repr(u8)]
pub enum Phase {
    /// Initial state before the slide has started.
    #[default]
    Unstarted,
    /// Displaying the question without accepting answers.
    Question,
    /// Accepting answers from players.
    Answers,
    /// Displaying results with correct answers and statistics.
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
    QuestionAnnouncement {
        /// Index of the slide (0-indexing)
        index: usize,
        /// Total count of slides
        count: usize,
        /// Question text (i.e. what's being asked)
        question: S,
        /// Accompanying media
        #[serde(deserialize_with = "known_media")]
        media: Option<Media<S>>,
        /// Time before answers will be released, or `None` for host-paced
        #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
        duration: Option<Duration>,
        /// Accept answers from players
        accept_answers: bool,
    },
    /// (HOST ONLY): Number of players who answered the question
    AnswersCount(usize),
    /// Results of the game including correct answers and statistics of how many they got chosen
    AnswersResults {
        /// Correct answers
        answers: Vec<String>,
        /// Statistics of how many times each answer was chosen
        results: Vec<(S, usize)>,
        /// Case-sensitive check for answers
        case_sensitive: bool,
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
    QuestionAnnouncement {
        /// Index of the current slide
        index: usize,
        /// Total number of slides in the game
        count: usize,
        /// The question text being asked
        question: S,
        /// Optional media content accompanying the question
        #[serde(deserialize_with = "known_media")]
        media: Option<Media<S>>,
        /// Remaining time for the question to be displayed without its answers, or `None` for host-paced
        #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
        duration: Option<Duration>,
        /// Whether to accept text answers from players
        accept_answers: bool,
        /// Number of players who have answered so far, once answers are open
        #[serde(skip_serializing_if = "Option::is_none")]
        answered_count: Option<usize>,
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
        /// Correct answers for this question
        answers: Vec<String>,
        /// Statistics of player submissions: (answer_text, count)
        results: Vec<(S, usize)>,
        /// Whether the answer matching was case-sensitive
        case_sensitive: bool,
        /// Why the right answer is right, absent when the host wrote nothing
        #[serde(skip_serializing_if = "Option::is_none")]
        explanation: Option<S>,
    },
}

impl<S> SyncMessage<S> {
    /// The part the slide is at.
    pub fn phase(&self) -> Phase {
        match self {
            Self::SlideAnnouncement { .. } => Phase::Unstarted,
            Self::QuestionAnnouncement {
                accept_answers: false, ..
            } => Phase::Question,
            Self::QuestionAnnouncement {
                accept_answers: true, ..
            } => Phase::Answers,
            Self::AnswersResults { .. } => Phase::AnswersResults,
        }
    }

    /// The slide's place in the quiz, and how many slides that has.
    pub(super) fn place(&self) -> (usize, usize) {
        let (Self::SlideAnnouncement { index, count, .. }
        | Self::QuestionAnnouncement { index, count, .. }
        | Self::AnswersResults { index, count, .. }) = self;
        (*index, *count)
    }

    /// How long this part takes, unless that is up to the host.
    pub(super) fn duration(&self) -> Option<Duration> {
        match self {
            Self::SlideAnnouncement { duration, .. } | Self::QuestionAnnouncement { duration, .. } => *duration,
            Self::AnswersResults { .. } => None,
        }
    }

    /// Whether players are asked for something now.
    pub(super) fn is_open(&self) -> bool {
        matches!(
            self,
            Self::QuestionAnnouncement {
                accept_answers: true,
                ..
            }
        )
    }

    /// Whether its results are up.
    pub(super) fn has_results(&self) -> bool {
        matches!(self, Self::AnswersResults { .. })
    }

    fn asked(self) -> Option<Asked<S>> {
        let (Self::QuestionAnnouncement {
            index,
            count,
            question,
            media,
            ..
        }
        | Self::AnswersResults {
            index,
            count,
            question,
            media,
            ..
        }) = self
        else {
            return None;
        };
        Some(Asked {
            index,
            count,
            question,
            media,
        })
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
            UpdateMessage::QuestionAnnouncement {
                index,
                count,
                question,
                media,
                duration,
                accept_answers,
            } => Self::QuestionAnnouncement {
                index,
                count,
                question,
                media,
                duration,
                accept_answers,
                answered_count: accept_answers.then_some(0),
            },
            UpdateMessage::AnswersCount(answers) => {
                let mut now = before?;
                if let Self::QuestionAnnouncement { answered_count, .. } = &mut now {
                    *answered_count = Some(answers);
                }
                now
            }
            UpdateMessage::AnswersResults {
                answers,
                results,
                case_sensitive,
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
                    case_sensitive,
                    explanation,
                }
            }
        })
    }
}
