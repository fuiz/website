//! Something to read, with nothing to answer.

use std::time::Duration;

use garde::Validate;
use serde::{Deserialize, Serialize};
use serde_with::DurationMilliSeconds;

use crate::{Media, settings::Settings, uploaded};

/// Configuration for an info slide
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Validate)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(rename = "InfoSlideConfig", optional_fields = nullable))]
#[garde(context(Settings as ctx))]
pub struct SlideConfig {
    /// The heading shown at the top of the slide
    #[garde(length(chars, min = ctx.question.min_title_length, max = ctx.question.max_title_length))]
    pub title: String,
    /// Body copy shown under the heading
    #[garde(length(chars, max = ctx.info_slide.max_body_length))]
    #[serde(default)]
    pub body: Option<String>,
    /// Accompanying media
    #[garde(custom(uploaded))]
    pub media: Option<Media>,
    /// How long the slide stays up before the game moves on.
    /// `None` means host-paced: the slide waits for the host.
    #[garde(custom(|val, ctx: &Settings| ctx.question.validate_time_limit(val)))]
    #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
    #[cfg_attr(feature = "ts", ts(as = "Option<u64>"))]
    pub duration: Option<Duration>,
}
