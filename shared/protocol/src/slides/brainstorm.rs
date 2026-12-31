//! Ideas, and then votes for them.

use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_with::DurationMilliSeconds;

use super::{Asked, Question};
use crate::content::{Media, known_media};

/// Lifecycle phases for a brainstorm slide.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[repr(u8)]
pub enum Phase {
    /// Initial state before the slide has started.
    #[default]
    Unstarted,
    /// Displaying the prompt without the idea input.
    Question,
    /// Collecting ideas from players.
    Ideas,
    /// Voting on the collected ideas.
    Voting,
    /// Displaying the board ranked by votes.
    AnswersResults,
}

/// What one player did in a brainstorm, for the host's list of answers.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct TakenPart {
    /// The ideas they gave.
    pub ideas: Vec<String>,
    /// The ideas they voted for.
    pub votes: Vec<String>,
}

/// One idea on the board and how many votes it drew.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(rename = "BrainstormIdea"))]
pub struct IdeaResult {
    /// The idea as it was contributed.
    pub text: String,
    /// How many votes it drew.
    pub votes: usize,
}

/// Aggregated results for a brainstorm slide.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(rename = "BrainstormResults"))]
pub struct Results {
    /// The board ranked by votes, ties broken by the order ideas arrived.
    pub ideas: Vec<IdeaResult>,
    /// Number of players who cast at least one vote.
    pub voter_count: usize,
    /// Number of players who contributed at least one idea.
    pub contributor_count: usize,
}

/// Messages sent to listeners to update their pre-existing brainstorm state.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub enum UpdateMessage<S> {
    /// Announces the upcoming slide's type and scoring (the `Unstarted` phase).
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
    /// Announces the prompt without the idea input
    QuestionAnnouncement(Question<S>),
    /// Opens the idea-collection window
    IdeasAnnouncement {
        /// Time before idea collection closes, or `None` for host-paced
        #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
        duration: Option<Duration>,
        /// How many ideas a single player may contribute
        max_ideas: usize,
        /// Maximum length of an idea
        max_idea_length: usize,
    },
    /// (HOST ONLY) A new idea landed on the board
    IdeaAdded(S),
    /// (HOST ONLY) Reports the number of players who have submitted or voted
    AnswersCount(usize),
    /// Opens voting on the collected board
    VotingAnnouncement {
        /// Time before voting closes, or `None` for host-paced
        #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
        duration: Option<Duration>,
        /// The board, in the order ideas arrived
        ideas: Vec<S>,
        /// How many votes a single player may cast
        max_votes: usize,
    },
    /// Shows the board ranked by votes
    AnswersResults {
        /// Aggregated votes
        results: Results,
    },
}

/// Messages sent to listeners who lack pre-existing brainstorm state.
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
    /// Synchronizes the prompt announcement phase
    QuestionAnnouncement(Question<S>),
    /// Synchronizes the idea-collection phase
    IdeasAnnouncement {
        /// Index of the current slide
        index: usize,
        /// Total number of slides in the game
        count: usize,
        /// The prompt being brainstormed
        question: S,
        /// Optional media content accompanying the prompt
        #[serde(deserialize_with = "known_media")]
        media: Option<Media<S>>,
        /// Remaining collection time, or `None` for host-paced
        #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
        duration: Option<Duration>,
        /// The board so far, in the order ideas arrived
        ideas: Vec<S>,
        /// How many ideas a single player may contribute
        max_ideas: usize,
        /// Maximum length of an idea
        max_idea_length: usize,
        /// (PLAYER ONLY): how many ideas on the board are this player's, absent
        /// until they have contributed
        #[serde(skip_serializing_if = "Option::is_none")]
        own_ideas: Option<usize>,
        /// Number of players who have already contributed
        #[serde(default)]
        answered_count: usize,
    },
    /// Synchronizes the voting phase
    VotingAnnouncement {
        /// Index of the current slide
        index: usize,
        /// Total number of slides in the game
        count: usize,
        /// The prompt being brainstormed
        question: S,
        /// Optional media content accompanying the prompt
        #[serde(deserialize_with = "known_media")]
        media: Option<Media<S>>,
        /// Remaining voting time, or `None` for host-paced
        #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
        duration: Option<Duration>,
        /// The board, in the order ideas arrived
        ideas: Vec<S>,
        /// How many votes a single player may cast
        max_votes: usize,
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
        /// The prompt that was brainstormed
        question: S,
        /// Optional media content that accompanied the prompt
        #[serde(deserialize_with = "known_media")]
        media: Option<Media<S>>,
        /// Aggregated votes
        results: Results,
    },
}

impl<S> SyncMessage<S> {
    /// The part the slide is at.
    pub fn phase(&self) -> Phase {
        match self {
            Self::SlideAnnouncement { .. } => Phase::Unstarted,
            Self::QuestionAnnouncement { .. } => Phase::Question,
            Self::IdeasAnnouncement { .. } => Phase::Ideas,
            Self::VotingAnnouncement { .. } => Phase::Voting,
            Self::AnswersResults { .. } => Phase::AnswersResults,
        }
    }

    /// The slide's place in the quiz, and how many slides that has.
    pub(super) fn place(&self) -> (usize, usize) {
        let (Self::SlideAnnouncement { index, count, .. }
        | Self::QuestionAnnouncement(Question { index, count, .. })
        | Self::IdeasAnnouncement { index, count, .. }
        | Self::VotingAnnouncement { index, count, .. }
        | Self::AnswersResults { index, count, .. }) = self;
        (*index, *count)
    }

    /// How long this part takes, unless that is up to the host.
    pub(super) fn duration(&self) -> Option<Duration> {
        match self {
            Self::SlideAnnouncement { duration, .. }
            | Self::QuestionAnnouncement(Question { duration, .. })
            | Self::IdeasAnnouncement { duration, .. }
            | Self::VotingAnnouncement { duration, .. } => *duration,
            Self::AnswersResults { .. } => None,
        }
    }

    /// Whether players are asked for something now.
    pub(super) fn is_open(&self) -> bool {
        matches!(self, Self::IdeasAnnouncement { .. } | Self::VotingAnnouncement { .. })
    }

    /// Whether its results are up.
    pub(super) fn has_results(&self) -> bool {
        matches!(self, Self::AnswersResults { .. })
    }

    fn asked(self) -> Option<Asked<S>> {
        let (Self::QuestionAnnouncement(Question {
            index,
            count,
            question,
            media,
            ..
        })
        | Self::IdeasAnnouncement {
            index,
            count,
            question,
            media,
            ..
        }
        | Self::VotingAnnouncement {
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
            UpdateMessage::QuestionAnnouncement(question) => Self::QuestionAnnouncement(question),
            UpdateMessage::IdeasAnnouncement {
                duration,
                max_ideas,
                max_idea_length,
            } => {
                let Asked {
                    index,
                    count,
                    question,
                    media,
                } = before?.asked()?;
                Self::IdeasAnnouncement {
                    index,
                    count,
                    question,
                    media,
                    duration,
                    ideas: Vec::new(),
                    max_ideas,
                    max_idea_length,
                    own_ideas: None,
                    answered_count: 0,
                }
            }
            UpdateMessage::IdeaAdded(idea) => {
                let mut now = before?;
                if let Self::IdeasAnnouncement { ideas, .. } = &mut now {
                    ideas.push(idea);
                }
                now
            }
            UpdateMessage::AnswersCount(answers) => {
                let mut now = before?;
                if let Self::IdeasAnnouncement { answered_count, .. }
                | Self::VotingAnnouncement { answered_count, .. } = &mut now
                {
                    *answered_count = answers;
                }
                now
            }
            UpdateMessage::VotingAnnouncement {
                duration,
                ideas,
                max_votes,
            } => {
                let Asked {
                    index,
                    count,
                    question,
                    media,
                } = before?.asked()?;
                Self::VotingAnnouncement {
                    index,
                    count,
                    question,
                    media,
                    duration,
                    ideas,
                    max_votes,
                    answered_count: 0,
                }
            }
            UpdateMessage::AnswersResults { results } => {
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
                    results,
                }
            }
        })
    }
}
