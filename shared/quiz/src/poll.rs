//! A vote, with nothing to be right about.

use std::time::Duration;

use garde::Validate;
use serde::{Deserialize, Serialize};
use serde_with::DurationMilliSeconds;

use crate::{Media, TextOrMedia, in_words, settings::Settings, uploaded, valid_content};

/// Configuration for a poll slide
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Validate)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(rename = "PollConfig", optional_fields = nullable))]
#[garde(context(Settings as ctx))]
pub struct SlideConfig {
    /// The question title, represents what's being asked
    #[garde(length(chars, min = ctx.question.min_title_length, max = ctx.question.max_title_length))]
    pub title: String,
    /// Accompanying media
    #[garde(custom(uploaded))]
    pub media: Option<Media>,
    /// Duration of the slide-announcement intro shown before the question.
    /// Absent means a default duration; `null` means host-paced.
    #[garde(custom(|val, ctx: &Settings| ctx.question.validate_introduce_slide(val)))]
    #[serde(
        default = "crate::default_introduce_slide",
        with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>"
    )]
    #[cfg_attr(feature = "ts", ts(as = "Option<u64>"))]
    pub introduce_slide: Option<Duration>,
    /// Time before the options are displayed.
    /// `None` means host-paced: the host must manually advance.
    #[garde(custom(|val, ctx: &Settings| ctx.question.validate_introduce_question(val)))]
    #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
    #[cfg_attr(feature = "ts", ts(as = "Option<u64>"))]
    pub introduce_question: Option<Duration>,
    /// Time where players can vote.
    /// `None` means host-paced: no timer, host advances manually.
    #[garde(custom(|val, ctx: &Settings| ctx.question.validate_time_limit(val)))]
    #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
    #[cfg_attr(feature = "ts", ts(as = "Option<u64>"))]
    pub time_limit: Option<Duration>,
    /// Points awarded. Polls collect opinions, so this is `0` in practice; the
    /// field exists so every slide type announces its scoring the same way.
    #[garde(skip)]
    #[serde(default)]
    pub points_awarded: u64,
    /// The options players vote between
    #[garde(length(max = ctx.poll.max_answer_count), inner(custom(valid_content)))]
    pub answers: Vec<TextOrMedia>,
}

impl SlideConfig {
    /// One of the options in words.
    pub fn describe(&self, pick: usize) -> String {
        in_words(self.answers.get(pick), pick)
    }
}
