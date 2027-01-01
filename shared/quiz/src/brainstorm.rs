//! Ideas to have and to vote for, with nothing to be right about.

use std::time::Duration;

use garde::Validate;
use serde::{Deserialize, Serialize};
use serde_with::DurationMilliSeconds;

use crate::{
    Media,
    settings::{BrainstormSettings, Settings},
    text::{composed, plain},
    uploaded,
};

/// Configuration for a brainstorm slide
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Validate)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(rename = "BrainstormConfig", optional_fields = nullable))]
#[garde(context(Settings as ctx))]
pub struct SlideConfig {
    /// The prompt players brainstorm against
    #[garde(length(chars, min = ctx.question.min_title_length, max = ctx.question.max_title_length))]
    pub title: String,
    /// Accompanying media
    #[garde(custom(uploaded))]
    pub media: Option<Media>,
    /// Duration of the slide-announcement intro shown before the prompt.
    /// Absent means a default duration; `null` means host-paced.
    #[garde(custom(|val, ctx: &Settings| ctx.question.validate_introduce_slide(val)))]
    #[serde(
        default = "crate::default_introduce_slide",
        with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>"
    )]
    #[cfg_attr(feature = "ts", ts(as = "Option<u64>"))]
    pub introduce_slide: Option<Duration>,
    /// Time before the idea input is displayed.
    /// `None` means host-paced: the host must manually advance.
    #[garde(custom(|val, ctx: &Settings| ctx.question.validate_introduce_question(val)))]
    #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
    #[cfg_attr(feature = "ts", ts(as = "Option<u64>"))]
    pub introduce_question: Option<Duration>,
    /// Time where players can contribute ideas.
    /// `None` means host-paced: no timer, host advances manually.
    #[garde(custom(|val, ctx: &Settings| ctx.question.validate_time_limit(val)))]
    #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
    #[cfg_attr(feature = "ts", ts(as = "Option<u64>"))]
    pub idea_time_limit: Option<Duration>,
    /// Time where players can vote on the board.
    /// `None` means host-paced: no timer, host advances manually.
    #[garde(custom(|val, ctx: &Settings| ctx.question.validate_time_limit(val)))]
    #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
    #[cfg_attr(feature = "ts", ts(as = "Option<u64>"))]
    pub vote_time_limit: Option<Duration>,
    /// Points awarded. Brainstorms collect opinions, so this is `0` in
    /// practice; the field exists so every slide type announces the same way.
    #[garde(skip)]
    #[serde(default)]
    pub points_awarded: u64,
    /// How many ideas a single player may contribute
    #[garde(range(min = 1, max = ctx.brainstorm.max_ideas_per_player))]
    #[serde(default = "default_ideas_per_player")]
    pub max_ideas_per_player: u32,
    /// How many votes a single player may cast
    #[garde(range(min = 1, max = ctx.brainstorm.max_votes_per_player))]
    #[serde(default = "default_votes_per_player")]
    pub max_votes_per_player: u32,
    /// Maximum length of an idea in characters
    #[garde(range(min = 1, max = ctx.brainstorm.max_idea_length))]
    #[serde(default = "default_idea_length")]
    pub max_idea_length: u32,
}

fn default_ideas_per_player() -> u32 {
    BrainstormSettings::default().max_ideas_per_player
}

fn default_votes_per_player() -> u32 {
    BrainstormSettings::default().max_votes_per_player
}

fn default_idea_length() -> u32 {
    BrainstormSettings::default().max_idea_length
}

impl SlideConfig {
    /// An idea as the board keeps it.
    pub fn trimmed_idea(&self, idea: &str) -> String {
        idea.trim().chars().take(self.max_idea_length as usize).collect()
    }

    /// What two spellings of one idea share. Empty when nothing is visible.
    pub fn idea_key(&self, idea: &str) -> String {
        composed(&plain(&self.trimmed_idea(idea))).to_lowercase()
    }
}
