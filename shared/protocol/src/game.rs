//! About the game around the slides.

use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_with::DurationMilliSeconds;
use uuid::Uuid;

use crate::{HostScreen, slides};

/// Auto-advance as the host's controls show it.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct AutoAdvanceStatus {
    /// Whether auto-advance is on.
    pub running: bool,
    /// The advance counting down on the current screen, if any.
    pub next: Option<NextAdvance>,
}

/// A countdown to an automatic "Next", for [`AutoAdvanceStatus`].
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct NextAdvance {
    /// The screen being advanced past. The host compares it against its own
    /// screen, so a countdown never shows on a screen it doesn't belong to.
    pub screen: HostScreen,
    /// Time left before the game advances.
    #[serde(with = "serde_with::As::<DurationMilliSeconds<u64>>")]
    #[cfg_attr(feature = "ts", ts(type = "number"))]
    pub remaining: Duration,
    /// The full length of the countdown.
    #[serde(with = "serde_with::As::<DurationMilliSeconds<u64>>")]
    #[cfg_attr(feature = "ts", ts(type = "number"))]
    pub delay: Duration,
}

/// One player's answer to the current slide, for the host's response list.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct PlayerResponse<S> {
    /// The player's name.
    pub name: S,
    /// What they answered, phrased by the slide that asked.
    pub answer: String,
    /// In a brainstorm, `answer` holds the votes, or the ideas of someone who
    /// didn't vote. This has both, each under its own name.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub brainstorm: Option<slides::brainstorm::TakenPart>,
}

/// One team's membership, for the host's roster view.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct TeamRoster<S> {
    /// The team's name.
    pub name: S,
    /// Its members, in the order they take turns.
    pub members: Vec<TeamMember<S>>,
}

/// One member of a team, for [`TeamRoster`].
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct TeamMember<S> {
    /// The player's name.
    pub name: S,
    /// Whether they currently hold a socket. A member who drops stays on the
    /// roster, so the host sees a team playing short rather than a team that
    /// silently shrank.
    pub connected: bool,
}

/// Update messages sent to participants about game state changes
///
/// These messages inform participants about changes that affect their
/// view or interaction with the game.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub enum UpdateMessage<S, Q, O> {
    /// Assign a unique ID to a participant
    IdAssign(Uuid),
    /// A player joined the waiting screen; host-only incremental event.
    /// Carries just the one name, not a full `WaitingScreen` roster.
    PlayerJoined(S),
    /// A player left the waiting screen; host-only incremental event.
    PlayerLeft(S),
    /// Sent to a participant just before they are forcibly removed by the host
    Kicked,
    /// Sent just before the connection is closed because the participant could
    /// not join: the game is locked or at maximum players. The client should
    /// surface the reason and stop reconnecting.
    CannotJoin(JoinError),
    /// Update the team display screen with every team name
    TeamDisplay(Vec<S>),
    /// (HOST ONLY): who answered the current slide, and what they answered.
    /// Sent in reply to [`crate::IncomingHostMessage::RequestResponses`].
    ///
    /// Every answer on file, never a sample: this backs the end-of-game response
    /// export, where a dropped row is a missing answer rather than a longer
    /// screen. One entry per player bounds it.
    PlayerResponses(Vec<PlayerResponse<S>>),
    /// (HOST ONLY): auto-advance was switched, or a countdown started.
    AutoAdvance(AutoAdvanceStatus),
    /// (HOST ONLY): who is on each team, and which of them are still connected.
    /// Sent in reply to [`crate::IncomingHostMessage::RequestTeamRosters`].
    TeamRosters(Vec<TeamRoster<S>>),
    /// Prompt the participant to choose a name
    NameChoose,
    /// Confirm a name assignment
    NameAssign(S),
    /// Report an error with name validation
    NameError(NameError),
    /// Send leaderboard information
    Leaderboard {
        /// The leaderboard data to display
        leaderboard: LeaderboardMessage<S>,
    },
    /// Send individual score information
    Score {
        /// The player's score information
        score: Option<ScoreMessage>,
    },
    /// Send game summary information
    Summary(SummaryMessage<Q, O>),
    /// Inform player to find a team (team games only)
    FindTeam(S),
    /// (PLAYER ONLY): the names of the others on the player's team, sent ahead
    /// of [`UpdateMessage::FindTeam`].
    Teammates(Vec<S>),
    /// Confirm a teammate was added to the player's selection (response to
    /// [`crate::IncomingPlayerMessage::SearchTeammate`] when exactly one match found).
    TeammateSelected {
        /// The matched player's full name.
        name: S,
    },
    /// Disambiguation list of up to five names matching the query (response to
    /// [`crate::IncomingPlayerMessage::SearchTeammate`] when 0 or 2+ matches).
    TeammateSuggestions {
        /// Up to five candidate names, alphabetically sorted.
        suggestions: Vec<S>,
    },
    /// Confirm a teammate was removed (response to
    /// [`crate::IncomingPlayerMessage::DeselectTeammate`]).
    TeammateDeselected {
        /// The removed name.
        name: S,
    },
    /// (PLAYER ONLY): the slide that just finished, for the player's recap.
    RecapEntry(RecapEntry<S>),
}

/// Sync messages sent to participants to synchronize their view with game state
///
/// These messages are sent when participants connect or when their view
/// needs to be completely synchronized with the current game state.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub enum SyncMessage<S, Q, O> {
    /// (HOST ONLY) Sync the lobby with every player's name, in join order.
    /// Incremental updates flow via [`UpdateMessage::PlayerJoined`] /
    /// [`UpdateMessage::PlayerLeft`].
    WaitingScreen(Vec<S>),
    /// Sync the lobby for everyone else, who are shown how many have joined but
    /// not who: names reach the host alone, the same as `PlayerJoined` does.
    WaitingCount(usize),
    /// Sync team display screen with every team name
    TeamDisplay(Vec<S>),
    /// Sync leaderboard view with position information
    Leaderboard {
        /// Current slide index
        index: usize,
        /// Total number of slides
        count: usize,
        /// The leaderboard data to display
        leaderboard: LeaderboardMessage<S>,
    },
    /// Sync individual score view with position information
    Score {
        /// Current slide index
        index: usize,
        /// Total number of slides
        count: usize,
        /// The player's score information
        score: Option<ScoreMessage>,
    },
    /// Sync metadata about the game state
    Metainfo(MetainfoMessage),
    /// How the game looks. Sent before anything else, to everyone, so that no
    /// screen is drawn without it.
    Presentation(Presentation<S>),
    /// Sync game summary information
    Summary(SummaryMessage<Q, O>),
    /// Participant is not allowed to join
    NotAllowed,
    /// Sync team finding information
    FindTeam(S),
    /// Sync the preference-mode teammate picker.
    TeammatePicker {
        /// Maximum number of teammates this player may select.
        max_selection: usize,
        /// Names this player has already selected.
        selected: Vec<S>,
    },
    /// (PLAYER ONLY): every finished slide, for the player's recap.
    Recap(Vec<RecapEntry<S>>),
}

/// Summary information sent at the end of the game
///
/// This enum provides different views of the game results depending
/// on whether the recipient is a player or the host.
///
/// The server borrows `config` from the live game, so that broadcasting the
/// summary doesn't clone the entire slide list for every recipient.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub enum SummaryMessage<Q, O> {
    /// Summary for individual players
    Player {
        /// Player's final score information
        score: Option<ScoreMessage>,
        /// Points earned on each question
        points: Vec<u64>,
        /// The game configuration that was played
        config: Q,
    },
    /// Summary for the game host with detailed statistics
    Host {
        /// Statistics for each question: (correct_count, total_count)
        stats: Vec<(usize, usize)>,
        /// Total number of players who participated
        player_count: usize,
        /// Final results: (name, points) for all players
        results: Vec<(String, Vec<u64>)>,
        /// Team composition mapping: (team_name, \[player_names\])
        team_mapping: Vec<(String, Vec<String>)>,
        /// The game configuration that was played
        config: Q,
        /// Game options that were used
        options: O,
    },
}

/// Metadata information about the game state
///
/// This provides contextual information that participants need
/// to understand their current status and available actions.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub enum MetainfoMessage {
    /// Information for the game host
    Host {
        /// Whether the game is locked to new participants
        locked: bool,
        /// Whether this is a team game. Sent on every host sync because
        /// `TeamDisplay` only reaches the host while that screen is up, which
        /// leaves a host who reloaded mid-game with no other way to tell.
        teams: bool,
        /// Whether auto-advance is on, and the countdown on this screen.
        auto_advance: AutoAdvanceStatus,
    },
    /// Information for players
    Player {
        /// Player's current total score
        score: u64,
        /// Whether answers will be shown after questions
        show_answers: bool,
    },
}

/// How a game looks, chosen by the host for every screen in it.
///
/// Only for choices the screens must agree on: a player told to "pick the
/// knight" needs the knight the host sees. What suits one viewer, like a dark
/// theme, stays on their device.
///
/// The values are names the apps give meaning to. The server only checks that
/// they are short and relays them, so an app can add a symbol set without a
/// server release, and one it doesn't know falls back to its default. A new kind
/// of choice is a new field here.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct Presentation<S> {
    /// The set of symbols that stand for the answers. `None` leaves it to the app.
    pub symbols: Option<S>,
}

impl Presentation<String> {
    /// The same, borrowed.
    pub fn as_deref(&self) -> Presentation<&str> {
        Presentation {
            symbols: self.symbols.as_deref(),
        }
    }
}

/// Why someone couldn't join.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum JoinError {
    /// No more players fit in
    MaximumPlayers,
    /// The host lets nobody else in
    Locked,
    /// Something newer than this app. The server doesn't send this one.
    #[serde(other)]
    Other,
}

/// What is wrong with a name someone asked for.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub enum NameError {
    /// Someone else has it
    Used,
    /// The player has one already
    Assigned,
    /// There is nothing in it
    Empty,
    /// It is not fit for a classroom
    Sinful,
    /// It is too long
    TooLong,
    /// Something newer than this app. The server doesn't send this one.
    #[serde(other)]
    Other,
}

/// Leaderboard data structure for display
///
/// Contains both current standings and previous round standings
/// for comparison and ranking visualization.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct LeaderboardMessage<S> {
    /// Current leaderboard standings, whole and in descending score order
    pub current: Vec<(S, u64)>,
    /// Previous round's standings for comparison
    pub prior: Vec<(S, u64)>,
}

/// Score information for a player or team
///
/// Contains the player's current score and their position in the leaderboard.
/// This information is sent to players so they can see their performance.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct ScoreMessage {
    /// Total points earned by the player or team
    pub points: u64,
    /// Current position in the leaderboard, counted from 0 and shared by
    /// everyone on the same score
    pub position: usize,
    /// Points separating them from the next score up. Absent for the leaders.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub behind: Option<u64>,
    /// The position of whoever has that next score up, which a tie can put
    /// more than one above theirs. Absent for the leaders.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub next_position: Option<usize>,
    /// Whether someone else is on the same score
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    #[cfg_attr(feature = "ts", ts(optional, as = "Option<bool>"))]
    pub tied: bool,
}

/// How one answer fared.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub enum Verdict {
    /// Fully right.
    Correct,
    /// Earned some of the points but not all, like a multiple-answer question
    /// with one choice missed.
    Partial,
    /// Earned nothing.
    Incorrect,
    /// The player gave no answer.
    Unanswered,
    /// An answer to an opinion slide: there is nothing to be right about.
    Recorded,
}

/// One slide of a player's recap, as sent to that player.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(rename = "FinishedSlide"))]
pub struct RecapEntry<S> {
    /// The slide's position in the quiz.
    pub index: usize,
    /// The question's number as players count them, from 1.
    pub number: usize,
    /// What was asked.
    pub question: S,
    /// What the player answered, absent when they did not.
    pub answer: Option<S>,
    /// The teammate who gave that answer, absent when it is the player's own.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub answered_by: Option<S>,
    /// The right answer, absent when the slide has none to name.
    pub correct_answer: Option<S>,
    /// Why that is right, absent when the host wrote nothing.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub explanation: Option<S>,
    /// Whether the slide has a right answer, so a player who skipped a poll
    /// is not counted as missing a question.
    pub graded: bool,
    /// How the player's answer fared.
    pub verdict: Verdict,
    /// Points earned on the slide, absent when the game hides scores. In a team
    /// game these are the team's.
    pub points: Option<u64>,
}
