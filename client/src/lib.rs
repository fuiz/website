//! Following a live game, for whatever shows it.
//!
//! A [`Player`] or a [`Host`] is given every message the server sends, just as it came, and
//! answers with an update: what to draw now (see [`view`]), what to send back and what to remember. The
//! website and any other app do the rest: hold the connection, keep the time, store what they
//! are told to and draw the screens in the reader's language.
//!
//! A [`Practice`] is a quiz gone through alone, with no server: it takes the server's part, and draws
//! the same screens.
//!
//! So nothing in here connects to anything, reads a clock or writes to storage. Where the time
//! matters it is passed in, in milliseconds.

mod host;
mod message;
mod player;
mod practice;
mod slide;
pub mod view;
#[cfg(feature = "web")]
mod web;

pub use host::{ClosingPodium, Host, HostUpdate, Responses, Standings, Timer};
pub use message::Message;
pub use player::{Player, PlayerUpdate, Podium, deselect_teammate, search_teammate};
pub use practice::Practice;
