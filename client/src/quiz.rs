//! A quiz as it gets to an app, which may be older than the quiz.

use std::{error::Error, fmt};

use fuiz_quiz::SlideConfig;
use serde::{Deserialize, Serialize};
use serde_json::Value;

/// A quiz, as far as this version knows what is in it.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct Quiz {
    /// What it is called
    pub title: String,
    /// Its slides. One that this version can't read, as when its kind is newer, is `None`, so that
    /// the others keep their places.
    pub slides: Vec<Option<SlideConfig>>,
}

/// Why a text is no quiz.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum QuizError {
    /// It can't be read at all, like a file that was cut short.
    NotJson,
    /// It is something else, as it has no slides.
    NoSlides,
}

impl fmt::Display for QuizError {
    fn fmt(&self, to: &mut fmt::Formatter<'_>) -> fmt::Result {
        to.write_str(match self {
            Self::NotJson => "the quiz isn't JSON",
            Self::NoSlides => "the quiz has no list of slides",
        })
    }
}

impl Error for QuizError {}

/// Reads a quiz from JSON, such as a file or what the library has.
///
/// # Errors
///
/// If there is no quiz in it. A slide this version can't read is no reason for that.
pub fn read_quiz(text: &str) -> Result<Quiz, QuizError> {
    let quiz: Value = serde_json::from_str(text).map_err(|_| QuizError::NotJson)?;
    if quiz["slides"].is_array() {
        Ok(Quiz::from(&quiz))
    } else {
        Err(QuizError::NoSlides)
    }
}

impl From<&Value> for Quiz {
    fn from(quiz: &Value) -> Self {
        let slides = quiz["slides"].as_array().map_or(&[][..], Vec::as_slice);
        Self {
            title: quiz["title"].as_str().unwrap_or_default().into(),
            slides: slides
                .iter()
                .map(|slide| SlideConfig::deserialize(slide).ok())
                .collect(),
        }
    }
}
