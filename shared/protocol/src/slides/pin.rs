//! A spot on a picture.

use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_with::DurationMilliSeconds;

use super::{Asked, Question};
use crate::content::{Media, known_media};

/// A spot on a picture. Both numbers go from 0 to 1, whatever size it is shown at.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(rename = "PinPoint"))]
pub struct Point {
    /// How far from the left
    pub x: f64,
    /// How far from the top
    pub y: f64,
}

/// The part of the picture that is right.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(rename = "PinShape"))]
#[allow(missing_docs)]
pub enum Shape {
    /// By its corner nearest to the top left
    Rectangle { x: f64, y: f64, width: f64, height: f64 },
    /// By its middle
    Ellipse {
        center: Point,
        radius_x: f64,
        radius_y: f64,
    },
    /// By its corners
    Polygon { points: Vec<Point> },
}

/// Lifecycle phases for a pin slide.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[repr(u8)]
pub enum Phase {
    /// Initial state before the slide has started.
    #[default]
    Unstarted,
    /// Displaying the question without the pinnable image.
    Question,
    /// Showing the image and accepting pins.
    Answers,
    /// Displaying every pin, and the target when there is one.
    AnswersResults,
}

/// Aggregated results for a pin slide.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(rename = "PinResults"))]
pub struct Results {
    /// Individual pins, capped at the configured reporting limit so a very
    /// large room doesn't ship a megabyte of coordinates.
    pub pins: Vec<Point>,
    /// Number of players who pinned inside the target, or `None` for drop pins.
    pub correct_count: Option<usize>,
    /// Number of players who pinned at all.
    pub total_count: usize,
}

/// Messages sent to listeners to update their pre-existing pin state.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub enum UpdateMessage<S> {
    /// Announces the upcoming question's type and scoring (the `Unstarted` phase).
    SlideAnnouncement {
        /// Index of the current slide (0-based)
        index: usize,
        /// Total number of slides in the game
        count: usize,
        /// Maximum points awarded for a pin inside the target
        points_awarded: u64,
        /// Duration of the intro, or `None` for host-paced
        #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
        duration: Option<Duration>,
        /// Whether this slide has a target to aim at
        scored: bool,
    },
    /// Announces the question without the pinnable image
    QuestionAnnouncement(Question<S>),
    /// Opens the pinning window
    AnswersAnnouncement {
        /// Time before pinning closes, or `None` for host-paced
        #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
        duration: Option<Duration>,
        /// Whether this slide has a target to aim at
        scored: bool,
    },
    /// (HOST ONLY) Reports the number of players who have pinned
    AnswersCount(usize),
    /// Shows every pin, and the target when there is one
    AnswersResults {
        /// The region that earned points, or `None` for drop pins
        correct_area: Option<Shape>,
        /// Every player pin, for the host's map. Absent for everyone else,
        /// whose screen shows only their own pin against the target.
        results: Option<Results>,
        /// Why the right answer is right, absent when the host wrote nothing
        #[serde(skip_serializing_if = "Option::is_none")]
        explanation: Option<S>,
    },
}

/// Messages sent to listeners who lack pre-existing pin state.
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
        /// Maximum points awarded for a pin inside the target
        points_awarded: u64,
        /// Remaining intro time, or `None` for host-paced
        #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
        duration: Option<Duration>,
        /// Whether this slide has a target to aim at
        scored: bool,
    },
    /// Synchronizes the question announcement phase
    QuestionAnnouncement(Question<S>),
    /// Synchronizes the pinning phase
    AnswersAnnouncement {
        /// Index of the current slide
        index: usize,
        /// Total number of slides in the game
        count: usize,
        /// The question text being asked
        question: S,
        /// The image players pin on
        #[serde(deserialize_with = "known_media")]
        media: Option<Media<S>>,
        /// Remaining pinning time, or `None` for host-paced
        #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
        duration: Option<Duration>,
        /// Whether this slide has a target to aim at
        scored: bool,
        /// Number of players who have already pinned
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
        /// The image players pinned on
        #[serde(deserialize_with = "known_media")]
        media: Option<Media<S>>,
        /// The region that earned points, or `None` for drop pins
        correct_area: Option<Shape>,
        /// Every player pin, for the host's map. Absent for everyone else,
        /// whose screen shows only their own pin against the target.
        results: Option<Results>,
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
                scored,
            } => Self::SlideAnnouncement {
                index,
                count,
                points_awarded,
                duration,
                scored,
            },
            UpdateMessage::QuestionAnnouncement(question) => Self::QuestionAnnouncement(question),
            UpdateMessage::AnswersAnnouncement { duration, scored } => {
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
                    scored,
                    answered_count: 0,
                }
            }
            UpdateMessage::AnswersCount(answers) => before?.with_answers(answers),
            UpdateMessage::AnswersResults {
                correct_area,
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
                    correct_area,
                    results,
                    explanation,
                }
            }
        })
    }
}
