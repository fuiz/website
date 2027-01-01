//! Following a live game, for whatever shows it.
//!
//! A [`Player`] or a [`Host`] is given every message the server sends, just as it came, and
//! everything that is done on the screen. Each time it answers with an update: what to draw now (see
//! [`view`]), what to remember, and what to send back. The website and any other app do the rest:
//! hold the connection, keep the time, store what they are told to and draw the screens in the
//! reader's language.
//!
//! A [`Connection`] says when to connect, how long to wait, and when to try again or give up.
//!
//! A [`Practice`] is a quiz gone through alone, with no server: it takes the server's part, and
//! answers with the same screens.
//!
//! All that goes in and comes out is of types that other languages have too: no generics, no pairs
//! without names, and numbers of a known size.
//!
//! So nothing in here connects to anything, reads a clock or writes to storage. Where the time
//! matters it is passed in, in milliseconds.

mod connection;
mod host;
mod message;
mod player;
mod practice;
mod quiz;
mod slide;
mod told;
mod version;
pub mod view;
#[cfg(feature = "web")]
mod web;

pub use connection::{Condition, Connection, GameStatus, Happened, Past, Role, Step, Todo};
pub use fuiz_quiz::options::Presentation;
pub use host::{ClosingPodium, Host, HostUpdate, Responses, Timer};
pub use message::{Ignored, Message, introduction};
pub use player::{Player, PlayerUpdate, Podium};
pub use practice::{Practice, PracticeUpdate};
pub use quiz::{Quiz, QuizError, read_quiz};
pub use version::Side;
