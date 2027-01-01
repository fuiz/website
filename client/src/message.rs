//! What the server says, and how it is told something.

use fuiz_protocol::{
    IncomingGhostMessage, IncomingHostMessage, IncomingMessage, IncomingPlayerMessage, IncomingUnassignedMessage,
};
use serde::{Deserialize, Serialize};
use serde_json::Value;

/// All there is to what is on screen. The quiz and how it is played are passed on as they are.
pub type SyncMessage = fuiz_protocol::SyncMessage<String, Value, Value>;

/// Something new since then.
pub type UpdateMessage = fuiz_protocol::UpdateMessage<String, Value, Value>;

/// Anything the server says, to a player or to the host.
#[derive(Debug, Clone)]
pub enum Message {
    /// All there is to a screen.
    Sync(SyncMessage),
    /// Something new.
    Update(UpdateMessage),
}

/// Why nothing came of something. Everything goes on as it was.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub enum Ignored {
    /// The server said something this version doesn't know of. The game goes on, but the app may
    /// miss something of it, so this is a reason to look for an update.
    NotUnderstood,
    /// There is no place for it on the screen that is up, like an answer where none is asked for,
    /// one of the wrong sort, or a second "Next".
    OutOfPlace,
}

impl Message {
    /// Understands what the server said, unless it is something this version doesn't know of.
    pub fn read(text: &str) -> Option<Self> {
        fn read<'a, T: Deserialize<'a>>(message: &'a Value) -> Option<T> {
            T::deserialize(message).ok()
        }
        let message: Value = serde_json::from_str(text).ok()?;
        // The larger one is tried first, as an update would do with a part of it. Serde could do
        // all of this by itself, for a much larger download.
        if let Some(message) = message.get("Game") {
            read(message)
                .map(|all| Self::Sync(SyncMessage::Game(all)))
                .or_else(|| read(message).map(|news| Self::Update(UpdateMessage::Game(news))))
        } else {
            read(&message)
                .map(|all| Self::Sync(SyncMessage::Slide(all)))
                .or_else(|| read(&message).map(|news| Self::Update(UpdateMessage::Slide(news))))
        }
    }
}

/// What to send on a new connection before anything else: who this is, by what an update said to
/// remember, or that the server has yet to say so.
pub fn introduction(remembered: Option<&str>) -> String {
    let id = remembered.and_then(|id| id.parse().ok());
    say(&IncomingMessage::Ghost(
        id.map_or(IncomingGhostMessage::DemandId, IncomingGhostMessage::ClaimId),
    ))
}

fn say(message: &IncomingMessage) -> String {
    serde_json::to_string(message).expect("there is nothing in a message that JSON can't have")
}

pub(crate) fn as_host(message: IncomingHostMessage) -> String {
    say(&IncomingMessage::Host(message))
}

pub(crate) fn as_player(message: IncomingPlayerMessage) -> String {
    say(&IncomingMessage::Player(message))
}

pub(crate) fn as_newcomer(message: IncomingUnassignedMessage) -> String {
    say(&IncomingMessage::Unassigned(message))
}
