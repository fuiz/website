//! # Fuiz Game Library
//!
//! This library provides the core game logic for the Fuiz quiz game system.
//! It handles game sessions, player management, different question types,
//! leaderboards, and real-time synchronization between players and hosts.

#![cfg_attr(all(coverage_nightly, test), feature(coverage_attribute))]
use serde::{Deserialize, Serialize};

pub use fuiz_quiz::{Fuiz, options, settings};

pub mod game;
pub mod game_id;
pub mod leaderboard;
mod names;
pub mod recap;
pub mod session;
pub mod slides;
pub mod teams;
pub mod tick;
pub mod time;
// Replaying a log means reconstructing persisted state, which is exactly what
// `serializable` gates. Without it a `Game` cannot round-trip at all, so the
// log would have nothing to rebuild from.
#[cfg(feature = "serializable")]
pub mod wal;
pub mod watcher;

/// Everything there is to what is on screen, for whoever has just connected.
pub type SyncMessage<'a> = fuiz_protocol::SyncMessage<&'a str, &'a Fuiz, &'a options::Options>;

/// Something new, for everyone who was there already.
pub type UpdateMessage<'a> = fuiz_protocol::UpdateMessage<&'a str, &'a Fuiz, &'a options::Options>;

/// Alarm messages for timed events in different question types
///
/// These messages are used to handle time-based events like question
/// timeouts or countdown warnings.
#[derive(Debug, Clone, derive_more::From, Serialize, Deserialize)]
pub enum AlarmMessage {
    /// Multiple choice question alarms
    MultipleChoice(slides::multiple_choice::AlarmMessage),
    /// Type answer question alarms
    TypeAnswer(slides::type_answer::AlarmMessage),
    /// Order question alarms
    Order(slides::order::AlarmMessage),
    /// Slider question alarms
    Slider(slides::slider::AlarmMessage),
    /// Scale (agreement / NPS) question alarms
    Scale(slides::scale::AlarmMessage),
    /// Poll alarms
    Poll(slides::poll::AlarmMessage),
    /// Pin (pin answer / drop pin) question alarms
    Pin(slides::pin::AlarmMessage),
    /// Free-text (word cloud / open ended) question alarms
    FreeText(slides::free_text::AlarmMessage),
    /// Brainstorm alarms
    Brainstorm(slides::brainstorm::AlarmMessage),
    /// Info slide alarms
    InfoSlide(slides::info_slide::AlarmMessage),
    /// Advances a host-paced screen once its auto-advance delay runs out
    AutoAdvance(game::AutoAdvanceAlarm),
}

#[cfg(test)]
#[cfg_attr(coverage_nightly, coverage(off))]
mod tests {
    use super::*;

    #[test]
    fn test_sync_message_to_message() {
        let players = vec!["Player1", "Player2"];
        let sync_msg = SyncMessage::Game(crate::game::SyncMessage::WaitingScreen(players));
        let json_str = serde_json::to_string(&sync_msg).expect("default serializer cannot fail");

        assert!(json_str.contains("Game"));
        assert!(json_str.contains("WaitingScreen"));
        assert!(json_str.contains("Player1"));
    }

    #[test]
    fn test_update_message_to_message() {
        let update_msg = UpdateMessage::Game(crate::game::UpdateMessage::PlayerJoined("Player1"));
        let json_str = serde_json::to_string(&update_msg).expect("default serializer cannot fail");

        assert!(json_str.contains("Game"));
        assert!(json_str.contains("PlayerJoined"));
        assert!(json_str.contains("Player1"));
    }
}
