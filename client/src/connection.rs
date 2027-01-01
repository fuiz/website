//! When to connect to a game, how long to wait for the server, and when to try again or give up.
//!
//! A [`Connection`] only decides. It is told what [`Happened`] and when, and answers with what
//! there is [`Todo`]. Whoever uses it holds the real connection, sets one timer and listens for the
//! screen going dark and the network coming and going.

use serde::{Deserialize, Serialize};

use crate::version::Side;

/// How often to try getting back into a game that was under way: about two minutes' worth.
const RECONNECT_ATTEMPTS: u32 = 30;

/// How often to try reaching a game that was never joined, before saying it can't be.
const CONNECT_ATTEMPTS: u32 = 3;

/// The pause before the first attempt. It doubles with each, up to the longest.
const FIRST_PAUSE_MS: f64 = 300.0;
const LONGEST_PAUSE_MS: f64 = 4_000.0;

/// How long to wait for a word, as a weak signal can leave a connection hanging for minutes.
const PATIENCE_MS: f64 = 10_000.0;

/// How long a server that is there may take over a reply before something else is the matter.
const SILENCE_MS: f64 = 4_000.0;

/// How long coming back to the game may take before the screen mentions it.
const SLOW_MS: f64 = 1_500.0;

/// How long the host may hear nothing before asking the server whether it is still there.
const QUIET_MS: f64 = 20_000.0;

/// How soon a server that is there replies, once the device says it is offline.
const OFFLINE_MS: f64 = 1_000.0;

/// How long out of sight is enough for a phone to have cut the connection.
const AWAY_MS: f64 = 5_000.0;

/// A connection that worked for less than this doesn't count, or a server that hangs up on
/// everyone would be called again and again without end.
const LASTED_MS: f64 = 5_000.0;

/// What the server closes a connection with when the same player or host has opened another.
const REPLACED: u16 = 4141;

/// Whose connection it is.
///
/// The host can ask the server something that is always answered, and so find out whether a
/// connection still works. A player has nothing to ask, and can only open a new one.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
#[cfg_attr(feature = "web", wasm_bindgen::prelude::wasm_bindgen)]
pub enum Role {
    /// Someone who plays along.
    Player,
    /// Whoever runs the game.
    Host,
}

/// What this device has of the game from before, such as before the page was loaded again.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
#[cfg_attr(feature = "web", wasm_bindgen::prelude::wasm_bindgen)]
pub enum Past {
    /// Nothing, so the code may as well be wrong.
    New,
    /// It has been in the game.
    Returning,
    /// It has the results, so the game is over.
    Finished,
}

/// What the server says about a game when asked over a request of its own.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "lowercase")]
pub enum GameStatus {
    /// The game is on.
    On,
    /// It is over, or there never was one.
    Over,
    /// There was no answer, or none that says anything about the game.
    Unreachable,
}

/// Something a [`Connection`] has to know of.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub enum Happened {
    /// The time asked for with [`Todo::wake_in`] is up.
    Wake,
    /// The server said something. A [`Player`](crate::Player) or a [`Host`](crate::Host) says what
    /// it came to.
    Heard {
        /// Whether it has said what to show, since this connection was opened.
        settled: bool,
        /// How many milliseconds until it has something new to say, if that is known.
        due: Option<u64>,
        /// Whether that was the last it had to say.
        over: bool,
    },
    /// One of the two is too old to understand the other, as the server's version says.
    Outdated {
        /// Which one that is.
        side: Side,
    },
    /// The server was sent something that it replies to. They say that too.
    Asked,
    /// The connection closed, or couldn't be opened.
    Closed {
        /// The reason, as WebSockets give it.
        code: u16,
    },
    /// The answer to [`Step::AskStatus`] is there.
    Answered {
        /// What it was.
        status: GameStatus,
    },
    /// The game can't be seen any more: another app is in front, or the screen is off.
    Hidden,
    /// It can be seen again.
    Shown,
    /// The device says it has lost the network.
    Offline,
    /// The device says the network is back.
    Online,
    /// The same game was opened somewhere else on this device.
    TakenOver,
}

/// How things are with the connection, as far as people should know.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub enum Condition {
    /// There is nothing to say about it. What the server said is on screen.
    Fine,
    /// It is being brought back. What was on screen stays, but nothing done there would arrive.
    Reconnecting,
    /// It was given up on. It is tried again once the device is back.
    Unreachable {
        /// Whether it worked before, so that this is a game to come back to.
        joined: bool,
    },
    /// The game goes on somewhere else, such as in another tab.
    Elsewhere,
    /// There is no playing until one of the two is updated.
    Outdated {
        /// Which one that is.
        side: Side,
    },
    /// The game is on but lets nobody in.
    Locked,
    /// The game is over, and the server no longer has the results.
    Over {
        /// Whether this device was in it. If not, the code may have been wrong.
        known: bool,
    },
}

/// One thing to do.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub enum Step {
    /// Open a new connection and say who this is, as soon as it is open. If there still is an
    /// old one, close it. Nothing more should be told of that one.
    Open,
    /// Close the connection. Nothing more should be told of it.
    Close,
    /// Ask the server whether the game is on, and tell the answer. After ten seconds without one
    /// it is unreachable.
    AskStatus,
    /// Send the server something that it always replies to. Only a host is told this.
    CheckIn,
    /// An answer given just now may never have arrived.
    DoubtAnswer,
    /// Show how things are.
    Show {
        /// What it is from now on.
        condition: Condition,
    },
}

/// What to do about something that happened.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct Todo {
    /// To be done now, in this order.
    pub steps: Vec<Step>,
    /// In how many milliseconds to tell [`Happened::Wake`]. This replaces what was asked before.
    pub wake_in: Option<f64>,
}

/// An open connection, or one being opened. All times are in milliseconds.
#[derive(Debug, Clone, Copy, Default)]
struct Line {
    /// When the server first said something on it.
    spoke_at: Option<f64>,
    /// When it last did.
    heard_at: f64,
    /// Whether it has said what to show.
    settled: bool,
    /// Whether the game is over, and this is only to get the results.
    for_results: bool,

    /// When to mention that it takes long.
    slow_at: Option<f64>,
    /// When to take it for lost, unless the server says something.
    lost_at: Option<f64>,
    /// When to ask why the server speaks but doesn't say what to show.
    puzzled_at: Option<f64>,
    /// Whether that was asked.
    puzzled: bool,
}

impl Line {
    /// Whether there is a game to ask about, and no reply that is still awaited.
    fn can_check_in(&self) -> bool {
        self.settled && self.lost_at.is_none()
    }
}

#[derive(Debug, Clone, Copy)]
enum Phase {
    /// There is a connection.
    Connected(Line),
    /// There is none, and the next attempt is at this time.
    Pausing(f64),
    /// The server was asked whether there is anything to come back to.
    Asking,
    /// Given up, until the device is back.
    Waiting,
    /// Nothing more is to come.
    Done,
}

/// Looks after the connection to one game.
#[derive(Debug, Clone)]
pub struct Connection {
    role: Role,
    past: Past,
    /// Between 0 and 1, and different for everyone.
    luck: f64,
    phase: Phase,
    condition: Condition,
    /// Whether the server has shown a screen of this game.
    joined: bool,
    /// The attempts since a connection last worked for a while.
    tried: u32,
    /// Since when the game can't be seen, if so.
    hidden_since: Option<f64>,
    /// What to do, collected while something is being dealt with.
    steps: Vec<Step>,
}

impl Connection {
    /// The first connection to a game, which is being opened right now. That always comes first, so
    /// it can be done before this is there.
    ///
    /// `luck` is a random number between 0 and 1. It sets how long the pauses are, so a class that
    /// drops off the Wi-Fi together doesn't come back in the same instant.
    pub fn new(role: Role, past: Past, luck: f64, now: f64) -> Self {
        Self {
            role,
            past,
            luck,
            phase: Phase::Connected(Line {
                lost_at: Some(now + PATIENCE_MS),
                ..Line::default()
            }),
            condition: Condition::Fine,
            joined: false,
            tried: 0,
            hidden_since: None,
            steps: Vec::new(),
        }
    }

    /// Takes in that something happened, and says what to do about it.
    pub fn tell(&mut self, what: Happened, now: f64) -> Todo {
        match what {
            Happened::Wake => self.wake(now),
            Happened::Heard { settled, due, over } => self.heard(settled, due, over, now),
            Happened::Outdated { side } => self.finish(Condition::Outdated { side }),
            Happened::Asked => self.expect_reply(now),
            Happened::Closed { code: REPLACED } | Happened::TakenOver => self.taken_over(),
            Happened::Closed { .. } => self.dropped(now),
            Happened::Answered { status } => self.answered(status, now),
            Happened::Hidden => self.hidden_since = self.hidden_since.or(Some(now)),
            Happened::Shown => {
                if let Some(since) = self.hidden_since.take() {
                    self.back(Some(now - since), now);
                }
            }
            Happened::Offline => self.offline(now),
            Happened::Online => self.back(None, now),
        }
        Todo {
            steps: std::mem::take(&mut self.steps),
            wake_in: self.wakes_at().map(|at| (at - now).max(0.0)),
        }
    }

    /// The next time at which there is something to do even if nothing happens.
    fn wakes_at(&self) -> Option<f64> {
        match &self.phase {
            Phase::Connected(line) => [line.slow_at, line.lost_at, line.puzzled_at, self.checks_in_at(line)]
                .into_iter()
                .flatten()
                .reduce(f64::min),
            Phase::Pausing(until) => Some(*until),
            Phase::Asking | Phase::Waiting | Phase::Done => None,
        }
    }

    /// When the host makes sure that the connection still works. It can die without anyone
    /// noticing, and who joins from then on would never show.
    fn checks_in_at(&self, line: &Line) -> Option<f64> {
        let is_due = self.role == Role::Host && self.hidden_since.is_none() && line.can_check_in();
        is_due.then_some(line.heard_at + QUIET_MS)
    }

    fn wake(&mut self, now: f64) {
        let is_up = |at: Option<f64>| at.is_some_and(|at| at <= now);
        let checks_in = matches!(&self.phase, Phase::Connected(line) if is_up(self.checks_in_at(line)));
        match &mut self.phase {
            Phase::Connected(line) => {
                if is_up(line.lost_at) {
                    self.dropped(now);
                    return;
                }
                if is_up(line.puzzled_at) {
                    line.puzzled_at = None;
                    line.puzzled = true;
                    self.steps.push(Step::AskStatus);
                }
                if is_up(line.slow_at) {
                    line.slow_at = None;
                    if self.comes_back() {
                        self.show(Condition::Reconnecting);
                    }
                }
                if checks_in {
                    self.check_in(now);
                }
            }
            Phase::Pausing(until) if *until <= now => self.ask_status(),
            _ => {}
        }
    }

    /// Whether there is a game on screen to come back to. Behind a notice that the connection is
    /// lost, trying again is quiet and doesn't go on for as long.
    fn comes_back(&self) -> bool {
        self.joined && !matches!(self.condition, Condition::Unreachable { .. })
    }

    fn heard(&mut self, settled: bool, due: Option<u64>, over: bool, now: f64) {
        let Phase::Connected(line) = &mut self.phase else {
            return;
        };
        line.spoke_at = line.spoke_at.or(Some(now));
        line.heard_at = now;
        line.settled = settled;
        line.puzzled = false;
        // An answer gets no reply to miss. But once the time for it is up there has to be a word,
        // or a player would wait on the same question for the rest of the game.
        line.lost_at = due.map(|due| now + due as f64 + SILENCE_MS);
        // Counted from the last word, as a long game's recap may take a slow phone a while.
        line.puzzled_at = (!settled && !over).then_some(now + SILENCE_MS);
        if settled {
            line.slow_at = None;
            self.joined = true;
            self.show(Condition::Fine);
        }
        if over {
            self.finish(Condition::Fine);
        }
    }

    /// Takes the connection for lost unless the server replies.
    fn expect_reply(&mut self, now: f64) {
        let Phase::Connected(line) = &mut self.phase else {
            return;
        };
        // From the first question left unanswered, however many are asked after it.
        match self.role {
            // Said well before giving up, or "Next" would seem to do nothing.
            Role::Host => {
                line.slow_at = line.slow_at.or(Some(now + SILENCE_MS));
                line.lost_at = line.lost_at.or(Some(now + PATIENCE_MS));
            }
            // A name that gets no reply may also mean that the game was locked meanwhile, which
            // some servers don't say. A new connection tells which.
            Role::Player => line.lost_at = line.lost_at.or(Some(now + SILENCE_MS)),
        }
    }

    /// Has the host ask whether the server is still there.
    fn check_in(&mut self, now: f64) {
        if matches!(&self.phase, Phase::Connected(line) if line.can_check_in()) {
            self.steps.push(Step::CheckIn);
            self.expect_reply(now);
        }
    }

    fn taken_over(&mut self) {
        if !matches!(self.phase, Phase::Done) {
            self.finish(Condition::Elsewhere);
        }
    }

    /// The connection is gone, or as good as gone.
    fn dropped(&mut self, now: f64) {
        let Phase::Connected(line) = self.phase else {
            return;
        };
        if line.for_results {
            self.finish(Condition::Over { known: true });
            return;
        }
        self.steps.push(Step::Close);
        if line.settled {
            self.steps.push(Step::DoubtAnswer);
        }
        if line.spoke_at.is_some_and(|at| now - at > LASTED_MS) {
            self.tried = 0;
        }
        if self.comes_back() {
            self.show(Condition::Reconnecting);
        }
        self.pause(now);
    }

    fn pause(&mut self, now: f64) {
        let doubled = FIRST_PAUSE_MS * f64::from(2_u32.saturating_pow(self.tried));
        self.phase = Phase::Pausing(now + doubled.min(LONGEST_PAUSE_MS) * (0.5 + self.luck));
    }

    fn ask_status(&mut self) {
        self.tried += 1;
        self.phase = Phase::Asking;
        self.steps.push(Step::AskStatus);
    }

    fn answered(&mut self, status: GameStatus, now: f64) {
        match self.phase {
            Phase::Connected(line) if line.puzzled => match status {
                GameStatus::Unreachable => self.dropped(now),
                // The server says nothing about a game it has forgotten,
                GameStatus::Over => self.finish(Condition::Over { known: self.is_known() }),
                // and nothing to someone without a name once the game is locked.
                GameStatus::On => self.finish(Condition::Locked),
            },
            Phase::Asking => self.try_again(status, now),
            _ => {}
        }
    }

    fn try_again(&mut self, status: GameStatus, now: f64) {
        let attempts = if self.comes_back() {
            RECONNECT_ATTEMPTS
        } else {
            CONNECT_ATTEMPTS
        };
        match status {
            // It ended while this device was away: the server may still have the results.
            GameStatus::Over if self.joined => self.open(true, now),
            GameStatus::Over => self.finish(Condition::Over { known: self.is_known() }),
            GameStatus::On if self.tried < attempts => self.open(false, now),
            GameStatus::Unreachable if self.tried < attempts => self.pause(now),
            // The host may have shut the server down along with the game.
            _ if self.past == Past::Finished && !self.joined => self.finish(Condition::Over { known: true }),
            _ => {
                self.phase = Phase::Waiting;
                self.show(Condition::Unreachable { joined: self.joined });
            }
        }
    }

    /// Whether the code was right at some time.
    fn is_known(&self) -> bool {
        self.joined || self.past != Past::New
    }

    fn open(&mut self, for_results: bool, now: f64) {
        self.phase = Phase::Connected(Line {
            for_results,
            slow_at: Some(now + SLOW_MS),
            lost_at: Some(now + PATIENCE_MS),
            ..Line::default()
        });
        self.steps.push(Step::Open);
    }

    /// The game is in sight again after `away` milliseconds, or the network is back.
    fn back(&mut self, away: Option<f64>, now: f64) {
        match self.phase {
            Phase::Pausing(_) => self.ask_status(),
            // Not from the background, where it could take the game from the tab in front.
            Phase::Waiting if self.hidden_since.is_none() => self.open_anew(now),
            Phase::Connected(line) if line.settled => match self.role {
                Role::Host => self.check_in(now),
                // The phone may have cut the connection without a word, and the game would go on
                // without this screen ever moving.
                Role::Player => {
                    if away.is_some_and(|away| away < AWAY_MS) {
                        return;
                    }
                    // An answer from before it was put away went out over a good connection.
                    if away.is_none() {
                        self.steps.push(Step::DoubtAnswer);
                    }
                    self.open_anew(now);
                }
            },
            _ => {}
        }
    }

    /// Opens a connection without asking first whether there is a game to come back to.
    fn open_anew(&mut self, now: f64) {
        self.tried = 1;
        self.open(false, now);
    }

    /// Devices are mistaken about this at times, as when a VPN comes and goes or the server is on
    /// this very network, and a game that goes on fine must not stop for it. So the host asks. A
    /// player, who can't, goes on and gets a new connection once the network is back.
    fn offline(&mut self, now: f64) {
        if self.role == Role::Player {
            return;
        }
        self.check_in(now);
        if let Phase::Connected(line) = &mut self.phase {
            let soon = now + OFFLINE_MS;
            line.lost_at = Some(line.lost_at.map_or(soon, |at| at.min(soon)));
        }
    }

    fn finish(&mut self, condition: Condition) {
        self.phase = Phase::Done;
        self.steps.push(Step::Close);
        self.show(condition);
    }

    fn show(&mut self, condition: Condition) {
        if self.condition != condition {
            self.condition = condition;
            self.steps.push(Step::Show { condition });
        }
    }
}
