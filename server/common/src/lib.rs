//! What the library and the backup have in common: how they take a request and answer it, and how
//! they let someone in with an account at another site.
//!
//! Both take and give the types of the `http` crate, so that they are the same on Cloudflare and
//! on a computer of one's own. Only passing those on is up to the server around them.

mod answer;
mod cookies;
pub mod login;
mod params;

pub use answer::{Answer, Body, empty, json, refusal, text};
pub use params::Params;

/// A request, with all that was sent in it.
pub type Request = http::Request<bytes::Bytes>;

/// Something nobody can guess.
///
/// # Panics
///
/// When there is no randomness to be had, which doesn't happen.
pub fn random() -> [u8; 16] {
    let mut bytes = [0; 16];
    getrandom::fill(&mut bytes).expect("there is always chance");
    bytes
}
