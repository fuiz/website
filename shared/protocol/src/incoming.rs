//! What an app says to the server.

use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::slides::SlidePosition;

/// Messages received from different types of participants
///
/// This enum categorizes incoming messages based on the sender's role,
/// ensuring that only appropriate messages are processed from each
/// participant type.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub enum IncomingMessage {
    /// Messages from disconnected clients trying to reconnect
    Ghost(IncomingGhostMessage),
    /// Messages from the game host
    Host(IncomingHostMessage),
    /// Messages from unassigned connections (not yet players)
    Unassigned(IncomingUnassignedMessage),
    /// Messages from active players
    Player(IncomingPlayerMessage),
}

/// Messages that can be sent by active players
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub enum IncomingPlayerMessage {
    /// Answer selected by index (for single-answer multiple choice questions)
    IndexAnswer(usize),
    /// Multiple answers selected by indices (for multi-answer multiple choice questions)
    IndexArrayAnswer(Vec<usize>),
    /// Text answer submitted (for type answer questions)
    StringAnswer(String),
    /// Array of strings submitted (for order, word cloud and brainstorm questions)
    StringArrayAnswer(Vec<String>),
    /// A numeric value submitted (for slider and scale questions)
    NumberAnswer(f64),
    /// A point on the slide's image, normalised to `0.0..=1.0` on both axes
    /// (for pin answer and drop pin questions)
    PointAnswer {
        /// Horizontal position as a fraction of the image width.
        x: f64,
        /// Vertical position as a fraction of the image height.
        y: f64,
    },
    /// Substring search for a teammate. Sent while the player is on the
    /// preference-mode picker; the server resolves matches and responds with
    /// either [`crate::game::UpdateMessage::TeammateSelected`] or
    /// [`crate::game::UpdateMessage::TeammateSuggestions`].
    SearchTeammate(String),
    /// Remove an exact name from the player's selected-teammates list.
    DeselectTeammate(String),
}

/// Messages that can be sent by unassigned connections
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub enum IncomingUnassignedMessage {
    /// Request to set a specific name and become a player
    NameRequest(String),
}

/// Messages that can be sent by disconnected clients trying to reconnect
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub enum IncomingGhostMessage {
    /// Request a new ID assignment
    DemandId,
    /// Attempt to reclaim a specific existing ID
    ClaimId(Uuid),
}

/// Messages that can be sent by the game host
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub enum IncomingHostMessage {
    /// Advance the screen identified by `HostScreen` to the next phase/slide.
    /// Carries the host's current screen so a stale duplicate is ignored.
    Next(HostScreen),
    /// Jump to a specific slide by index
    Index(usize),
    /// Lock or unlock the game to new participants
    Lock(bool),
    /// Switch auto-advance on (`true`) or off (`false`). Holds until switched
    /// again; the host's own "Next" keeps working either way.
    AutoAdvance(bool),
    /// Remove a player by their assigned name. Their watcher is dropped, so a
    /// reconnect comes back as a fresh unnamed participant rather than the
    /// kicked one.
    Kick(String),
    /// Ask for who answered the current slide and what they said.
    ///
    /// Pulled rather than pushed, so the traffic stays on the host's own socket
    /// and off every player's. The host asks once per results screen, because
    /// the join between names and answers is only available while the slide is
    /// still up, and the end-of-game response log needs every slide's answers.
    RequestResponses,
    /// Ask who is on each team. In a game without teams everyone is in one group
    /// without a name.
    ///
    /// Pulled for the same reason as [`Self::RequestResponses`], and pulled
    /// repeatedly rather than sent once: teams keep changing after they form,
    /// as late joiners are dealt onto them and kicked players drop off.
    RequestTeamRosters,
    /// End the quiz early: everyone goes to the final results, covering the
    /// questions whose answers were shown. A question still under way is dropped.
    End,
}

/// The host-facing screen a "Next" command was issued from.
///
/// Echoed back by the client so the server can ignore a stale "Next", e.g.
/// an impatient double-click made before the new screen rendered, which would
/// otherwise advance the slide twice (the answering window getting skipped).
/// A "Next" is acted on only when its screen still matches the live game state.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum HostScreen {
    /// Pre-game lobby (waiting screen or team display).
    Lobby,
    /// A question slide, tagged with the slide's own phase. Each slide type
    /// carries its own `Phase`, so question types
    /// are free to define their phases independently.
    Slide(SlidePosition),
    /// The post-question leaderboard for the slide at `index`.
    Leaderboard {
        /// Index of the slide whose leaderboard is shown.
        index: usize,
    },
    /// The final summary screen.
    Summary,
}
