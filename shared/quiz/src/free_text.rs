//! Words of the players' own, with nothing to be right about.

use fuiz_protocol::slides::free_text::Mode;
use std::time::Duration;

use garde::Validate;
use serde::{Deserialize, Serialize};
use serde_with::DurationMilliSeconds;

use crate::{
    Media,
    settings::{FreeTextSettings, Settings},
    text::{composed, plain},
    uploaded,
};

/// Configuration for a free-text slide
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Validate)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(rename = "FreeTextConfig", optional_fields = nullable))]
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
    /// Time before the input is displayed.
    /// `None` means host-paced: the host must manually advance.
    #[garde(custom(|val, ctx: &Settings| ctx.question.validate_introduce_question(val)))]
    #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
    #[cfg_attr(feature = "ts", ts(as = "Option<u64>"))]
    pub introduce_question: Option<Duration>,
    /// Time where players can submit entries.
    /// `None` means host-paced: no timer, host advances manually.
    #[garde(custom(|val, ctx: &Settings| ctx.question.validate_time_limit(val)))]
    #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
    #[cfg_attr(feature = "ts", ts(as = "Option<u64>"))]
    pub time_limit: Option<Duration>,
    /// Points awarded. Free-text slides collect opinions, so this is `0` in
    /// practice; the field exists so every slide type announces the same way.
    #[garde(skip)]
    #[serde(default)]
    pub points_awarded: u64,
    /// Which flavour of collection to run
    #[garde(skip)]
    #[serde(default)]
    pub mode: Mode,
    /// How many entries a single player may submit
    #[garde(range(min = 1, max = ctx.free_text.max_entries_per_player))]
    #[serde(default = "default_max_entries")]
    pub max_entries: u32,
    /// Maximum length of a single entry in characters
    #[garde(range(min = 1, max = ctx.free_text.max_entry_length))]
    #[serde(default = "default_max_entry_length")]
    pub max_entry_length: u32,
}

fn default_max_entries() -> u32 {
    1
}

fn default_max_entry_length() -> u32 {
    FreeTextSettings::default().max_entry_length
}

impl SlideConfig {
    /// Trims an entry, truncates it to the configured length, and, for word
    /// clouds, evens out case, spaces, dashes and apostrophes so that words
    /// that look alike pile into one. So do the two ways keyboards write a
    /// letter with an accent. Nothing visible is left as an empty entry.
    pub fn normalize(&self, entry: &str) -> String {
        let plain = plain(entry);
        let truncate = |text: &str| {
            composed(text)
                .chars()
                .take(self.max_entry_length as usize)
                .collect::<String>()
        };
        match self.mode {
            Mode::WordCloud => truncate(&plain).to_lowercase(),
            Mode::OpenEnded if plain.is_empty() => plain,
            Mode::OpenEnded => truncate(entry.trim()),
        }
    }
}
