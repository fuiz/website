//! Whether this app and the server can understand each other.

use serde::{Deserialize, Serialize};

use crate::Happened;

/// One of the two that talk to each other.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub enum Side {
    /// What this is a part of: the website, or another app.
    App,
    /// The server the game is on.
    Server,
}

/// What there is to tell of when the server has said its version: whether one of the two is too
/// old to understand the other.
pub(crate) fn check(server: &str) -> Vec<Happened> {
    let outdated = outdated(env!("CARGO_PKG_VERSION"), server);
    outdated.map(|side| Happened::Outdated { side }).into_iter().collect()
}

/// Only the first number of a version says so: with the others, both go on understanding each
/// other. An app also understands servers that are one behind. One whose version makes no sense
/// gets the benefit of the doubt, as do those that are too old to say theirs.
fn outdated(app: &str, server: &str) -> Option<Side> {
    let major = |version: &str| version.split('.').next()?.parse::<u32>().ok();
    let (app, server) = (major(app)?, major(server)?);
    if app < server {
        Some(Side::App)
    } else if app > server + 1 {
        Some(Side::Server)
    } else {
        None
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_app_may_be_one_ahead_but_not_behind() {
        for (app, server, side) in [
            ("2.0.0", "2.0.0", None),
            ("2.0.0", "2.9.1", None),
            ("2.9.1", "2.0.0", None),
            ("3.0.0", "2.9.1", None),
            ("2.9.1", "3.0.0", Some(Side::App)),
            ("4.0.0", "2.9.1", Some(Side::Server)),
            ("4.0.0", "unknown", None),
            ("4.0.0", "", None),
        ] {
            assert_eq!(outdated(app, server), side, "{app} with {server}");
        }
    }
}
