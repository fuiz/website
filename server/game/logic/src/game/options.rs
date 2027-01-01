//! What the host chose for the game before opening it

use std::time::Duration;

use fuiz_protocol::game as protocol;
use garde::Validate;
use serde::{Deserialize, Serialize};
use serde_with::DurationMilliSeconds;

use crate::names;

/// Configuration options for team-based games
///
/// This struct defines how teams are formed and managed within a game session.
#[derive(Debug, Clone, Copy, Deserialize, Serialize, Validate)]
#[garde(context(crate::settings::Settings))]
pub struct TeamOptions {
    /// Maximum initial size for teams
    #[garde(range(min = 1, max = 5))]
    pub size: usize,
    /// Whether to assign players to random teams or let them choose preferences
    #[garde(skip)]
    pub assign_random: bool,
}

/// Policy for handling potentially profane player/team names.
///
/// Controls whether `Names::set_name` rejects entries that the rustrict
/// content filter flags as inappropriate. The censor adds significant
/// per-name CPU cost (per-character automaton + match table), so trusted
/// environments and benchmarks can opt out.
#[derive(Debug, Default, Clone, Copy, PartialEq, Eq, Deserialize, Serialize)]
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
#[garde(context(crate::settings::Settings as ctx))]
#[serde(default)]
pub struct AutoAdvance {
    /// Whether auto-advance is on when the game starts. The host can switch
    /// it either way during the game.
    #[garde(skip)]
    pub enabled: bool,
    /// The team display shown before the first slide of a team game.
    #[garde(custom(|val, ctx: &crate::settings::Settings| ctx.question.validate_auto_advance(val)))]
    #[serde(with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
    pub team_display: Option<Duration>,
    /// A question's results, its last phase.
    #[garde(custom(|val, ctx: &crate::settings::Settings| ctx.question.validate_auto_advance(val)))]
    #[serde(with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
    pub results: Option<Duration>,
    /// The leaderboard between slides.
    #[garde(custom(|val, ctx: &crate::settings::Settings| ctx.question.validate_auto_advance(val)))]
    #[serde(with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
    pub leaderboard: Option<Duration>,
    /// An info slide with no duration of its own.
    #[garde(custom(|val, ctx: &crate::settings::Settings| ctx.question.validate_auto_advance(val)))]
    #[serde(with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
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

/// Longest value [`Presentation`] accepts, in bytes.
const MAX_PRESENTATION_VALUE_LENGTH: usize = 24;

/// Checks that a presentation value is a short name, like `chess`. It is
/// relayed to every participant, so nothing longer or stranger gets through.
fn validate_presentation_value(value: Option<&str>) -> garde::Result {
    match value {
        None => Ok(()),
        Some(name)
            if (1..=MAX_PRESENTATION_VALUE_LENGTH).contains(&name.len())
                && name
                    .bytes()
                    .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-') =>
        {
            Ok(())
        }
        Some(_) => Err(garde::Error::new(format!(
            "must be 1 to {MAX_PRESENTATION_VALUE_LENGTH} lowercase letters, digits or hyphens"
        ))),
    }
}

/// How the game looks, chosen by the host for every screen in it.
///
/// Only for choices the screens must agree on: a player told to "pick the
/// knight" needs the knight the host sees. What suits one viewer, like a dark
/// theme, stays on their device.
///
/// The values are names the clients give meaning to. The server only bounds
/// and relays them, so a client can add a symbol set without a server release,
/// and one it doesn't know falls back to its default. A new kind of choice is
/// a new field here.
#[derive(Debug, Clone, Default, PartialEq, Eq, Deserialize, Serialize, Validate)]
#[garde(context(crate::settings::Settings))]
#[serde(default)]
pub struct Presentation {
    /// The set of symbols that mark answers. `None` leaves it to the client.
    #[garde(custom(|value: &Option<String>, _| validate_presentation_value(value.as_deref())))]
    pub symbols: Option<String>,
}

impl<'a> From<&'a Presentation> for protocol::Presentation<&'a str> {
    fn from(Presentation { symbols }: &'a Presentation) -> Self {
        Self {
            symbols: symbols.as_deref(),
        }
    }
}

/// Global configuration options for the game session
///
/// These options affect the overall behavior of the game, including
/// name generation, answer visibility, leaderboard display, and team formation.
#[derive(Debug, Clone, Deserialize, Serialize, Default, Validate)]
#[garde(context(crate::settings::Settings))]
pub struct Options {
    /// Style for automatically generated player names (None means players choose their own)
    #[garde(dive)]
    pub random_names: Option<names::NameStyle>,
    /// Whether to show correct answers on player devices after questions
    #[garde(skip)]
    pub show_answers: bool,
    /// Whether to skip showing leaderboards between questions
    #[garde(skip)]
    pub no_leaderboard: bool,
    /// Whether a right answer earns the same points however long it took
    #[garde(skip)]
    #[serde(default)]
    pub ignore_speed: bool,
    /// Team configuration (None means individual play)
    #[garde(dive)]
    pub teams: Option<TeamOptions>,
    /// Profanity-filter policy for submitted player and team names.
    /// Defaults to [`Profanity::Censor`]; existing payloads that omit the
    /// field deserialize to the default.
    #[garde(skip)]
    #[serde(default)]
    pub profanity: Profanity,
    /// Whether host-paced screens advance on their own, and after how long.
    /// Off by default.
    #[garde(dive)]
    #[serde(default)]
    pub auto_advance: AutoAdvance,
    /// How the game looks on every screen in it.
    #[garde(dive)]
    #[serde(default)]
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
