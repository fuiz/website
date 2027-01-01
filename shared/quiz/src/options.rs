//! What a host chooses for a game before opening it, and sends along with the quiz.

use std::time::Duration;

use fuiz_protocol::game as message;
use garde::Validate;
use serde::{Deserialize, Serialize};
use serde_with::DurationMilliSeconds;

use crate::{Fuiz, settings::Settings};

/// What a host sends to open a game.
#[derive(Debug, Serialize, Deserialize, Validate)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[garde(context(Settings))]
pub struct GameRequest {
    /// The quiz to play
    #[garde(dive)]
    pub config: Fuiz,
    /// How to play it
    #[garde(dive)]
    pub options: Options,
}

/// Defines the style of automatically generated player names
///
/// When random names are enabled, this enum determines what type of
/// names are generated for players who don't choose their own names.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, Serialize, Validate)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[garde(context(Settings))]
pub enum NameStyle {
    /// Roman-style names (praenomen + nomen, optionally + cognomen)
    Roman(
        #[garde(range(min = 2, max = 3))]
        #[cfg_attr(feature = "ts", ts(type = "2 | 3"))]
        u32,
    ),
    /// Pet-style names (adjective + animal combinations)
    Petname(
        #[garde(range(min = 2, max = 3))]
        #[cfg_attr(feature = "ts", ts(type = "2 | 3"))]
        u32,
    ),
}

impl Default for NameStyle {
    /// Default name style is Petname with 2 words
    fn default() -> Self {
        Self::Petname(2)
    }
}

/// The most players a team can start with.
pub const MAX_TEAM_SIZE: u32 = 5;

/// Configuration options for team-based games
///
/// This struct defines how teams are formed and managed within a game session.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, Serialize, Validate)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[garde(context(Settings))]
pub struct TeamOptions {
    /// Maximum initial size for teams
    #[garde(range(min = 1, max = MAX_TEAM_SIZE))]
    pub size: u32,
    /// Whether to assign players to random teams or let them choose preferences
    #[garde(skip)]
    pub assign_random: bool,
}

/// Policy for handling potentially profane player/team names.
///
/// Controls whether the server rejects names that the rustrict
/// content filter flags as inappropriate. The censor adds significant
/// per-name CPU cost (per-character automaton + match table), so trusted
/// environments and benchmarks can opt out.
#[derive(Debug, Default, Clone, Copy, PartialEq, Eq, Deserialize, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub enum Profanity {
    /// Reject names that rustrict considers inappropriate.
    #[default]
    Censor,
    /// Skip the rustrict check and accept any non-empty name.
    Allow,
}

/// Whether the game advances past host-paced screens on its own, and how long
/// each stays up first. A `None` delay leaves that screen waiting for the
/// host's "Next".
///
/// Only screens that would otherwise sit until the host acts are covered: a
/// slide's own timers already move its earlier phases along. The lobby and the
/// final summary are never advanced automatically.
///
/// Every field is optional on the wire; a missing one takes its value from
/// [`AutoAdvance::default`], so a client can switch auto-advance on without
/// choosing delays.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, Serialize, Validate)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(optional_fields = nullable))]
#[garde(context(Settings as ctx))]
#[serde(default)]
pub struct AutoAdvance {
    /// Whether auto-advance is on when the game starts. The host can switch
    /// it either way during the game.
    #[garde(skip)]
    #[cfg_attr(feature = "ts", ts(optional, as = "Option<_>"))]
    pub enabled: bool,
    /// The team display shown before the first slide of a team game.
    #[garde(custom(|val, ctx: &Settings| ctx.question.validate_auto_advance(val)))]
    #[serde(with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
    #[cfg_attr(feature = "ts", ts(as = "Option<u64>"))]
    pub team_display: Option<Duration>,
    /// A question's results, its last phase.
    #[garde(custom(|val, ctx: &Settings| ctx.question.validate_auto_advance(val)))]
    #[serde(with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
    #[cfg_attr(feature = "ts", ts(as = "Option<u64>"))]
    pub results: Option<Duration>,
    /// The leaderboard between slides.
    #[garde(custom(|val, ctx: &Settings| ctx.question.validate_auto_advance(val)))]
    #[serde(with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
    #[cfg_attr(feature = "ts", ts(as = "Option<u64>"))]
    pub leaderboard: Option<Duration>,
    /// An info slide with no duration of its own.
    #[garde(custom(|val, ctx: &Settings| ctx.question.validate_auto_advance(val)))]
    #[serde(with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
    #[cfg_attr(feature = "ts", ts(as = "Option<u64>"))]
    pub info_slide: Option<Duration>,
}

impl Default for AutoAdvance {
    /// Off, with delays long enough to read each screen. The team display is
    /// left to the host: players need time to find their teammates.
    fn default() -> Self {
        Self {
            enabled: false,
            team_display: None,
            results: Some(Duration::from_secs(8)),
            leaderboard: Some(Duration::from_secs(5)),
            info_slide: Some(Duration::from_secs(10)),
        }
    }
}

/// How a game looks, chosen by the host for every screen in it.
///
/// The values are names the apps give meaning to, and one that an app doesn't know falls back to
/// its default. [`message::Presentation`] says what belongs in here.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct Presentation {
    /// The set of symbols that stand for the answers. `None` leaves it to the app.
    pub symbols: Option<String>,
}

impl Presentation {
    /// The same as messages have it.
    pub fn to_message<'a, S: From<&'a str>>(&'a self) -> message::Presentation<S> {
        message::Presentation {
            symbols: self.symbols.as_deref().map(S::from),
        }
    }
}

impl From<message::Presentation<String>> for Presentation {
    fn from(message::Presentation { symbols }: message::Presentation<String>) -> Self {
        Self { symbols }
    }
}

/// Longest name a [`Presentation`] can hold, in bytes.
const MAX_PRESENTATION_VALUE_LENGTH: usize = 24;

/// Checks that what a presentation holds are short names, like `chess`. They are
/// relayed to every participant, so nothing longer or stranger gets through.
fn valid_presentation(Presentation { symbols }: &Presentation, _: &Settings) -> garde::Result {
    let is_short_name = |name: &String| {
        (1..=MAX_PRESENTATION_VALUE_LENGTH).contains(&name.len())
            && name
                .bytes()
                .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
    };
    if symbols.as_ref().is_none_or(is_short_name) {
        Ok(())
    } else {
        Err(garde::Error::new(format!(
            "must be 1 to {MAX_PRESENTATION_VALUE_LENGTH} lowercase letters, digits or hyphens"
        )))
    }
}

/// Global configuration options for the game session
///
/// These options affect the overall behavior of the game, including
/// name generation, answer visibility, leaderboard display, and team formation.
#[derive(Debug, Clone, Default, PartialEq, Eq, Deserialize, Serialize, Validate)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(rename = "FuizOptions"))]
#[garde(context(Settings))]
pub struct Options {
    /// Style for automatically generated player names (None means players choose their own)
    #[garde(dive)]
    pub random_names: Option<NameStyle>,
    /// Whether to show correct answers on player devices after questions
    #[garde(skip)]
    pub show_answers: bool,
    /// Whether to skip showing leaderboards between questions
    #[garde(skip)]
    pub no_leaderboard: bool,
    /// Whether a right answer earns the same points however long it took
    #[garde(skip)]
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional, as = "Option<_>"))]
    pub ignore_speed: bool,
    /// Team configuration (None means individual play)
    #[garde(dive)]
    #[cfg_attr(feature = "ts", ts(optional = nullable))]
    pub teams: Option<TeamOptions>,
    /// Profanity-filter policy for submitted player and team names.
    /// Defaults to [`Profanity::Censor`]; existing payloads that omit the
    /// field deserialize to the default.
    #[garde(skip)]
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional, as = "Option<_>"))]
    pub profanity: Profanity,
    /// Whether host-paced screens advance on their own, and after how long.
    /// Off by default.
    #[garde(dive)]
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional, as = "Option<_>"))]
    pub auto_advance: AutoAdvance,
    /// How the game looks on every screen in it.
    #[garde(custom(valid_presentation))]
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional, as = "Option<_>"))]
    pub presentation: Presentation,
}

impl Options {
    /// Builder-style override for the profanity policy. Useful for tests
    /// and benchmarks that want to construct an `Options` with the censor off.
    #[must_use]
    pub fn with_profanity(mut self, profanity: Profanity) -> Self {
        self.profanity = profanity;
        self
    }

    /// Builder-style override for whether answering fast earns more.
    #[must_use]
    pub fn with_ignore_speed(mut self, ignore_speed: bool) -> Self {
        self.ignore_speed = ignore_speed;
        self
    }

    /// Builder-style override for the auto-advance settings.
    #[must_use]
    pub fn with_auto_advance(mut self, auto_advance: AutoAdvance) -> Self {
        self.auto_advance = auto_advance;
        self
    }

    /// Builder-style override for the presentation.
    #[must_use]
    pub fn with_presentation(mut self, presentation: Presentation) -> Self {
        self.presentation = presentation;
        self
    }
}
