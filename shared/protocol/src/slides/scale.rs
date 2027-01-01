//! How much something applies.

use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_with::DurationMilliSeconds;

use super::{Asked, Question};
use crate::content::{Media, known_media};

/// What is written under the ends of a scale, and its middle.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(rename = "ScaleLabels", concrete(S = String), optional_fields = nullable))]
pub struct Labels<S> {
    /// Under the lowest point, e.g. "Strongly disagree"
    pub low: Option<S>,
    /// Under the middle one, e.g. "Neutral"
    pub mid: Option<S>,
    /// Under the highest one, e.g. "Strongly agree"
    pub high: Option<S>,
}

impl Labels<String> {
    /// The same, borrowed.
    pub fn as_deref(&self) -> Labels<&str> {
        Labels {
            low: self.low.as_deref(),
            mid: self.mid.as_deref(),
            high: self.high.as_deref(),
        }
    }
}

/// Which flavour of scale this slide presents.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(rename = "ScaleStyle"))]
pub enum Style {
    /// A short opinion scale between two opposing labels.
    #[default]
    Agreement,
    /// The 0-10 Net Promoter Score scale, reported with NPS statistics.
    Nps,
}

/// Lifecycle phases for a scale slide.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[repr(u8)]
pub enum Phase {
    /// Initial state before the slide has started.
    #[default]
    Unstarted,
    /// Displaying the question without the scale.
    Question,
    /// Showing the scale and accepting player ratings.
    Answers,
    /// Displaying the distribution of ratings.
    AnswersResults,
}

/// Net Promoter Score breakdown, present only on [`Style::Nps`] slides.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct NpsBreakdown {
    /// Ratings of 9 or 10.
    pub promoters: usize,
    /// Ratings of 7 or 8.
    pub passives: usize,
    /// Ratings of 6 or below.
    pub detractors: usize,
    /// `%promoters - %detractors`, in the conventional -100..100 range.
    pub score: f64,
}

/// Aggregated results for a scale slide.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(rename = "ScaleResults"))]
pub struct Results {
    /// One count per selectable point, ascending and aligned with the scale.
    pub counts: Vec<usize>,
    /// Mean rating, or `None` when nobody answered.
    pub average: Option<f64>,
    /// Number of players who answered.
    pub total_count: usize,
    /// NPS breakdown, present only for [`Style::Nps`].
    pub nps: Option<NpsBreakdown>,
}

/// Messages sent to listeners to update their pre-existing scale state.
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
        /// Which flavour of scale is coming up
        style: Style,
    },
    /// Announces the question without the scale
    QuestionAnnouncement(Question<S>),
    /// Reveals the scale and opens the answering window
    AnswersAnnouncement {
        /// Time before the answering window closes, or `None` for host-paced
        #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
        duration: Option<Duration>,
        /// Every selectable point, ascending
        points: Vec<i64>,
        /// Labels shown beneath the scale
        labels: Labels<S>,
        /// Which flavour of scale this is
        style: Style,
    },
    /// (HOST ONLY) Reports the number of players who have submitted ratings
    AnswersCount(usize),
    /// Shows the distribution of ratings
    AnswersResults {
        /// Every selectable point, ascending
        points: Vec<i64>,
        /// Labels shown beneath the scale
        labels: Labels<S>,
        /// Which flavour of scale this is
        style: Style,
        /// Aggregated player ratings
        results: Results,
    },
}

/// Messages sent to listeners who lack pre-existing scale state.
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
        /// Which flavour of scale is coming up
        style: Style,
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
        /// Every selectable point, ascending
        points: Vec<i64>,
        /// Labels shown beneath the scale
        labels: Labels<S>,
        /// Which flavour of scale this is
        style: Style,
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
        /// Every selectable point, ascending
        points: Vec<i64>,
        /// Labels shown beneath the scale
        labels: Labels<S>,
        /// Which flavour of scale this is
        style: Style,
        /// Aggregated player ratings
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
                style,
            } => Self::SlideAnnouncement {
                index,
                count,
                points_awarded,
                duration,
                style,
            },
            UpdateMessage::QuestionAnnouncement(question) => Self::QuestionAnnouncement(question),
            UpdateMessage::AnswersAnnouncement {
                duration,
                points,
                labels,
                style,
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
                    points,
                    labels,
                    style,
                    answered_count: 0,
                }
            }
            UpdateMessage::AnswersCount(answers) => before?.with_answers(answers),
            UpdateMessage::AnswersResults {
                points,
                labels,
                style,
                results,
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
                    points,
                    labels,
                    style,
                    results,
                }
            }
        })
    }
}
