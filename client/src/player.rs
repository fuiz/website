//! A game as one of its players sees it.

use fuiz_protocol::{
    IncomingPlayerMessage, IncomingUnassignedMessage, SyncMessage, UpdateMessage,
    game::{self, JoinError, MetainfoMessage, SummaryMessage},
    slides::Kind,
};
use fuiz_quiz::options::Presentation;
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::{
    Happened,
    message::{Ignored, Message, as_newcomer, as_player},
    quiz::Quiz,
    slide::Slide,
    view::{Answer, NameProblem, PlayerStanding, PlayerView, Problem, RecapEntry},
};

/// Codes are handed out again, so an old answer is no use to a later game.
const KEEP_MS: f64 = 60.0 * 60.0 * 1000.0;

/// An answer sent this shortly before the connection dropped may not have arrived.
const UNSURE_MS: f64 = 10.0 * 1000.0;

/// What a player's game is at.
#[allow(clippy::large_enum_variant)] // There is only ever one.
#[derive(Debug, Clone, PartialEq)]
enum State {
    /// A slide, with the points as far as they are known.
    Slide(Slide, u64),
    /// Anything else, just as it is shown.
    Other(PlayerView),
}

/// The player's answer to the question being played, to be kept through a restart or a dropped
/// connection. The server never sends it back, so without this a player who had answered would
/// be asked again, and then told that their time ran out.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
struct OwnAnswer {
    code: String,
    index: u32,
    kind: Kind,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    answered: Option<Answer>,
    /// The ideas put into a brainstorm, before the votes.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    contributed: Option<Vec<String>>,
    /// When it was given, in milliseconds.
    at: f64,
}

impl OwnAnswer {
    /// Reads what was kept, unless that was something else. Then there is nothing to go on with, just
    /// as when nothing was kept.
    fn read(kept: &str) -> Option<Self> {
        // By way of a `Value`, as messages are, so that the download has the code for only that.
        Self::deserialize(&serde_json::from_str::<Value>(kept).ok()?).ok()
    }

    fn write(&self) -> String {
        serde_json::to_string(self).expect("there is nothing in an answer that JSON can't have")
    }
}

/// Whether the results have to wait for the podium on the host's screen.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub enum Podium {
    /// It is coming up there now.
    Starts,
    /// Only if it was already under way when this player came back.
    MayBeOn,
    /// There is none, or it has been.
    None,
}

/// What came of something, for the app to do all of: show, remember, send and tell. Whatever is
/// `None` has not changed.
#[derive(Debug, Clone, Default, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct PlayerUpdate {
    /// What to show from now on. The next three come along with it.
    pub view: Option<PlayerView>,
    /// Names that screen, so a new one can be told from something new on this one.
    pub screen: Option<String>,
    /// Whether it waits for this player's answer.
    pub owes_answer: Option<bool>,
    /// Whether the question on it has that.
    pub has_answered: Option<bool>,
    /// How the game looks.
    pub presentation: Option<Presentation>,
    /// The player's name.
    pub name: Option<String>,
    /// The name of their team.
    pub team: Option<String>,
    /// Everyone else on it.
    pub teammates: Option<Vec<String>>,
    /// Whether the answers may be read on phones before the results.
    pub show_answers: Option<bool>,
    /// Every slide to look back at.
    pub recap: Option<Vec<RecapEntry>>,
    /// Whether the summary waits for the podium.
    pub podium: Option<Podium>,

    /// What to send to the server, now.
    pub send: Option<String>,
    /// What to tell the [`Connection`](crate::Connection) after that, in this order.
    pub tell: Vec<Happened>,
    /// Who this player is, to be told to the server on coming back.
    pub remember: Option<String>,
    /// The answer to keep, to be given to [`Player::new`] after a restart.
    pub keep_answer: Option<String>,
    /// The one that was kept has no more use.
    pub forget_answer: bool,
    /// This is a game that goes on, so results kept under its code are another one's.
    pub joined: bool,
    /// Nothing came of it, for this reason.
    pub ignored: Option<Ignored>,
}

/// One player's side of a game.
#[derive(Debug, Clone)]
#[allow(clippy::struct_excessive_bools)]
pub struct Player {
    code: String,
    state: Option<State>,
    points: u64,
    recap: Vec<RecapEntry>,

    /// The answer to the question being played.
    kept: Option<OwnAnswer>,
    /// The last answer as it went to the server.
    sent: Option<String>,
    /// Whether that one may have been lost with the connection.
    unsure: bool,
    /// Whether an answer was given on a screen from before a drop, and waits to hear if it is
    /// still asked for.
    held: bool,
    /// The name asked for, until the server has said something about it.
    wanted: Option<String>,

    /// Whether the screen is still from before the connection dropped.
    behind: bool,
    /// Whether the server has said what to show, since the last connection.
    settled: bool,
    /// Whether it has said who this player is, since then.
    named: bool,
}

impl Player {
    /// A player on the way into the game with this code, with the answer that was kept last.
    pub fn new(code: impl Into<String>, kept: Option<&str>) -> Self {
        Self {
            code: code.into(),
            state: None,
            points: 0,
            recap: Vec::new(),
            kept: kept.and_then(OwnAnswer::read),
            sent: None,
            unsure: false,
            held: false,
            wanted: None,
            behind: false,
            settled: false,
            named: false,
        }
    }

    /// What is on screen, if anything is yet. Updates say when that changes, so this is for an app
    /// that has to draw it all over again.
    pub fn view(&self) -> Option<PlayerView> {
        Some(self.state.as_ref()?.view())
    }

    /// A new connection to the same game. Until the server has said where the game is now, what
    /// is on screen is from before: an answer in it may never have arrived.
    pub fn reconnect(&mut self) {
        self.behind = true;
        self.settled = false;
        self.named = false;
    }

    /// The connection is gone, and an answer given just now may be too.
    pub fn doubt_answer(&mut self, now: f64) {
        self.unsure = self.kept.as_ref().is_some_and(|kept| now - kept.at <= UNSURE_MS);
    }

    /// There is no reaching the game. The update says so on screen, unless the app has something
    /// better to show, like results it kept.
    pub fn give_up(&mut self) -> PlayerUpdate {
        self.state = Some(State::Other(PlayerView::Error {
            problem: Problem::Connection,
        }));
        self.show(PlayerUpdate::default())
    }

    /// An update with everything about the screen that is up, and what else there is to it.
    fn show(&self, rest: PlayerUpdate) -> PlayerUpdate {
        PlayerUpdate {
            view: self.view(),
            screen: Some(self.screen()),
            owes_answer: Some(self.owes_answer()),
            has_answered: Some(self.has_answered()),
            ..rest
        }
    }

    /// Takes in what the server says, as it said it. Anything unheard of changes nothing.
    pub fn receive(&mut self, text: &str, now: f64) -> PlayerUpdate {
        let mut update = match Message::read(text) {
            Some(message) => self.take_in(message, now),
            None => PlayerUpdate {
                ignored: Some(Ignored::NotUnderstood),
                ..PlayerUpdate::default()
            },
        };
        let heard = Happened::Heard {
            settled: self.settled,
            due: self
                .on_slide()
                .filter(|_| update.view.is_some())
                .and_then(Slide::lasts)
                .filter(|left| *left > 0),
            over: matches!(update.view, Some(PlayerView::Error { .. } | PlayerView::Summary { .. })),
        };
        // Ahead of anything asked in return, whose reply is still to come.
        update.tell.insert(0, heard);
        update
    }

    fn take_in(&mut self, message: Message, now: f64) -> PlayerUpdate {
        let mut update = PlayerUpdate::default();
        // Nothing on a screen from before the connection dropped says anything about this one.
        let known = self.state.clone().filter(|_| !self.behind);
        let up = known.as_ref().and_then(State::on_slide);
        let next = match message {
            Message::Sync(SyncMessage::Slide(all)) => {
                Some(State::Slide(Slide::new(all, up), self.score(known.as_ref())))
            }
            Message::Update(UpdateMessage::Slide(news)) => {
                Slide::after(up, news).map(|slide| State::Slide(slide, self.score(known.as_ref())))
            }
            Message::Sync(SyncMessage::Game(message)) => self.synced(message, known.as_ref(), &mut update),
            Message::Update(UpdateMessage::Game(message)) => self.updated(message, known.as_ref(), &mut update),
        };
        let Some(next) = next else { return update };
        let shown = self.state.replace(next);
        self.arrive(shown.as_ref(), known.as_ref(), now, &mut update);
        self.show(update)
    }

    fn score(&self, known: Option<&State>) -> u64 {
        match known {
            Some(State::Slide(_, score) | State::Other(PlayerView::Score { score, .. })) => *score,
            _ => self.points,
        }
    }

    /// What is on screen after hearing all about where the game is, if that is about a screen.
    fn synced(
        &mut self,
        message: game::SyncMessage<String, Value, Value>,
        known: Option<&State>,
        update: &mut PlayerUpdate,
    ) -> Option<State> {
        let view = match message {
            game::SyncMessage::WaitingCount(player_count) => PlayerView::Waiting {
                player_count: player_count as u32,
            },
            game::SyncMessage::FindTeam(team) => self.in_team(team, update)?,
            game::SyncMessage::TeammatePicker {
                max_selection,
                selected,
            } => PlayerView::TeammatePicker {
                max_selection: max_selection as u32,
                selected,
                suggestions: Vec::new(),
                not_found: false,
            },
            game::SyncMessage::Score { index, count, score } => {
                self.scores((index as u32, count as u32), score.map(Into::into), known)
            }
            game::SyncMessage::Summary(summary) => Self::end(summary, known, update)?,
            game::SyncMessage::NotAllowed => PlayerView::Error {
                problem: Problem::Ended,
            },
            game::SyncMessage::Presentation(presentation) => {
                update.presentation = Some(presentation.into());
                return None;
            }
            game::SyncMessage::Metainfo(MetainfoMessage::Player { score, show_answers }) => {
                self.points = score;
                update.show_answers = Some(show_answers);
                return None;
            }
            game::SyncMessage::Recap(entries) => {
                let before = std::mem::take(&mut self.recap);
                self.recap = entries.into_iter().map(RecapEntry::from).collect();
                // The server doesn't know what the slides looked like.
                for entry in &mut self.recap {
                    if let Some(old) = before.iter().find(|old| old.index == entry.index) {
                        entry.choices.clone_from(&old.choices);
                        entry.symbols.clone_from(&old.symbols);
                    }
                }
                update.recap = Some(self.recap.clone());
                return None;
            }
            // Only hosts are told these.
            game::SyncMessage::WaitingScreen(_)
            | game::SyncMessage::TeamDisplay(_)
            | game::SyncMessage::Leaderboard { .. }
            | game::SyncMessage::Metainfo(MetainfoMessage::Host { .. }) => return None,
        };
        Some(State::Other(view))
    }

    /// What is on screen after something new, if that is about a screen.
    #[allow(clippy::too_many_lines)] // One message after the other
    fn updated(
        &mut self,
        message: game::UpdateMessage<String, Value, Value>,
        known: Option<&State>,
        update: &mut PlayerUpdate,
    ) -> Option<State> {
        let view = match message {
            game::UpdateMessage::IdAssign(id) => {
                update.remember = Some(id.to_string());
                return None;
            }
            game::UpdateMessage::NameChoose => PlayerView::NameChoose {
                sending: false,
                error: None,
            },
            game::UpdateMessage::NameError(problem) => {
                self.wanted = None;
                PlayerView::NameChoose {
                    sending: false,
                    error: Some(NameProblem::Refused { reason: problem }),
                }
            }
            game::UpdateMessage::NameAssign(name) => {
                self.wanted = None;
                self.named = true;
                update.name = Some(name);
                return None;
            }
            game::UpdateMessage::Kicked => {
                // Back in under a new name, the question can be answered again.
                self.forget_answer(update);
                PlayerView::Error {
                    problem: Problem::Kicked,
                }
            }
            game::UpdateMessage::CannotJoin(reason) => {
                let problem = match reason {
                    JoinError::MaximumPlayers => Problem::Full,
                    JoinError::Locked => Problem::Locked,
                    JoinError::Other => Problem::Other,
                };
                PlayerView::Error { problem }
            }
            game::UpdateMessage::Score { score } => {
                let place = known.and_then(State::place).unwrap_or((0, 1));
                self.scores(place, score.map(Into::into), known)
            }
            game::UpdateMessage::RecapEntry(told) => {
                let entry = RecapEntry::with(told, known.and_then(State::on_slide));
                self.recap.retain(|other| other.index != entry.index);
                self.recap.push(entry);
                self.recap.sort_by_key(|entry| entry.index);
                update.recap = Some(self.recap.clone());
                return None;
            }
            game::UpdateMessage::Teammates(names) => {
                update.teammates = Some(names);
                return None;
            }
            game::UpdateMessage::FindTeam(team) => self.in_team(team, update)?,
            game::UpdateMessage::TeammateSelected { name } => {
                let mut view = known?.view();
                let PlayerView::TeammatePicker {
                    selected,
                    suggestions,
                    not_found,
                    ..
                } = &mut view
                else {
                    return None;
                };
                if !selected.contains(&name) {
                    selected.push(name);
                }
                suggestions.clear();
                *not_found = false;
                view
            }
            game::UpdateMessage::TeammateSuggestions { suggestions: new } => {
                let mut view = known?.view();
                let PlayerView::TeammatePicker {
                    suggestions, not_found, ..
                } = &mut view
                else {
                    return None;
                };
                *not_found = new.is_empty();
                *suggestions = new;
                view
            }
            game::UpdateMessage::TeammateDeselected { name } => {
                let mut view = known?.view();
                let PlayerView::TeammatePicker { selected, .. } = &mut view else {
                    return None;
                };
                selected.retain(|other| *other != name);
                view
            }
            game::UpdateMessage::Summary(summary) => Self::end(summary, known, update)?,
            // Only hosts are told these.
            game::UpdateMessage::PlayerJoined(_)
            | game::UpdateMessage::PlayerLeft(_)
            | game::UpdateMessage::TeamDisplay(_)
            | game::UpdateMessage::PlayerResponses(_)
            | game::UpdateMessage::AutoAdvance(_)
            | game::UpdateMessage::TeamRosters(_)
            | game::UpdateMessage::Leaderboard { .. } => return None,
        };
        Some(State::Other(view))
    }

    fn in_team(&self, team: String, update: &mut PlayerUpdate) -> Option<PlayerView> {
        update.team = Some(team.clone());
        // Someone coming back is told their team ahead of their name, and only then what is on:
        // a question, more often than the teams.
        self.named.then_some(PlayerView::FindTeam { team })
    }

    fn end(
        summary: SummaryMessage<Value, Value>,
        known: Option<&State>,
        update: &mut PlayerUpdate,
    ) -> Option<PlayerView> {
        let SummaryMessage::Player { score, points, config } = summary else {
            return None;
        };
        let score = score.map(PlayerStanding::from);
        // Coming back to a game that is over, the podium has been and gone.
        update.podium = Some(match known {
            Some(state) if state.ends_on_podium(score, &config) => Podium::Starts,
            Some(_) => Podium::None,
            None => Podium::MayBeOn,
        });
        Some(PlayerView::Summary {
            score,
            points,
            config: Quiz::from(&config),
        })
    }

    fn scores(
        &self,
        (index, count): (u32, u32),
        standing: Option<PlayerStanding>,
        known: Option<&State>,
    ) -> PlayerView {
        PlayerView::Score {
            index,
            count,
            score: standing.map_or_else(|| self.score(known), |standing| standing.points),
            standing,
        }
    }

    /// Settles what a new screen means for an answer or a name that was given before it.
    fn arrive(&mut self, shown: Option<&State>, known: Option<&State>, now: f64, update: &mut PlayerUpdate) {
        self.behind = false;
        update.joined = !self.settled && !matches!(self.state, Some(State::Other(PlayerView::Error { .. })));
        self.settled = true;

        if let Some(State::Other(PlayerView::NameChoose { .. })) = self.state {
            // New to this game, whatever an earlier one with the same code left behind.
            self.forget_answer(update);
            let sending = matches!(shown, Some(State::Other(PlayerView::NameChoose { sending: true, .. })));
            if known.is_none() {
                if let Some(name) = self.wanted.take() {
                    // It got lost with the last connection. One that is lost again is given up.
                    self.state = Some(asking());
                    update.send = Some(name_request(&name));
                    update.tell.push(Happened::Asked);
                } else if sending {
                    self.state = Some(State::Other(PlayerView::NameChoose {
                        sending: false,
                        error: Some(NameProblem::Lost),
                    }));
                }
            }
        } else if let Some((index, _)) = self.state.as_ref().and_then(State::place)
            && known.and_then(State::place).is_none_or(|(old, _)| old != index)
        {
            let asked = self.owes_answer();
            // It never went out, so the results have to do without it.
            if self.held && !asked {
                self.forget_answer(update);
            }
            self.restore_answer(now);
            if (self.unsure || self.held)
                && asked
                && !self.owes_answer()
                && let (Some(kept), Some(sent)) = (&mut self.kept, &self.sent)
            {
                kept.at = now;
                update.keep_answer = Some(kept.write());
                update.send = Some(sent.clone());
            }
        }
        self.unsure = false;
        self.held = false;

        if let Some(slide) = self.on_slide_mut()
            && slide.came_late()
        {
            slide.answered = None;
        }
    }

    /// Whether the screen waits for this player's answer.
    pub fn owes_answer(&self) -> bool {
        self.on_slide()
            .is_some_and(|slide| slide.now.is_open() && !slide.has_answer())
    }

    fn on_slide(&self) -> Option<&Slide> {
        self.state.as_ref()?.on_slide()
    }

    fn on_slide_mut(&mut self) -> Option<&mut Slide> {
        match &mut self.state {
            Some(State::Slide(slide, _)) => Some(slide),
            _ => None,
        }
    }

    /// Gives an answer to the question on screen, if it is of the sort that takes.
    pub fn answer(&mut self, answer: Answer, now: f64) -> PlayerUpdate {
        let Some(message) = self.on_slide_mut().and_then(|slide| slide.give(answer)).map(as_player) else {
            return PlayerUpdate {
                ignored: Some(Ignored::OutOfPlace),
                ..PlayerUpdate::default()
            };
        };
        self.sent = Some(message.clone());
        // Sent now, it would count for whatever question the game has got to meanwhile. Nor is it
        // kept until it goes out: after a restart it would pass for sent.
        self.held = self.held || self.behind;
        self.keep_answer(now);
        let mut update = PlayerUpdate::default();
        if !self.held {
            update.keep_answer = self.kept.as_ref().map(OwnAnswer::write);
            update.send = Some(message);
        }
        self.show(update)
    }

    fn keep_answer(&mut self, now: f64) {
        let Some(slide) = self.on_slide() else { return };
        self.kept = Some(OwnAnswer {
            code: self.code.clone(),
            index: slide.index(),
            kind: slide.now.kind(),
            answered: slide.answered.clone(),
            contributed: slide.contributed.clone(),
            at: now,
        });
    }

    fn forget_answer(&mut self, update: &mut PlayerUpdate) {
        self.kept = None;
        update.forget_answer = true;
    }

    /// Puts the kept answer back on a screen of the same question that has come without it.
    fn restore_answer(&mut self, now: f64) {
        let Some(kept) = self.kept.clone() else { return };
        if kept.code != self.code || now - kept.at > KEEP_MS {
            return;
        }
        // Before the answers are open, this is another game's question.
        if let Some(slide) = self.on_slide_mut()
            && slide.now.kind() == kept.kind
            && slide.index() == kept.index
            && (slide.now.is_open() || slide.now.has_results())
        {
            slide.answered = slide.answered.take().or(kept.answered);
            slide.contributed = slide.contributed.take().or(kept.contributed);
        }
    }

    /// Asks for a name. The server's word on it comes later.
    pub fn choose_name(&mut self, name: &str) -> PlayerUpdate {
        self.wanted = Some(name.into());
        self.state = Some(asking());
        self.show(PlayerUpdate {
            send: Some(name_request(name)),
            tell: vec![Happened::Asked],
            ..PlayerUpdate::default()
        })
    }

    /// Asks the server who is called something like this.
    pub fn search_teammate(&self, query: &str) -> PlayerUpdate {
        PlayerUpdate {
            send: Some(as_player(IncomingPlayerMessage::SearchTeammate(query.into()))),
            ..PlayerUpdate::default()
        }
    }

    /// Takes someone off the list of wanted teammates.
    pub fn deselect_teammate(&self, name: &str) -> PlayerUpdate {
        PlayerUpdate {
            send: Some(as_player(IncomingPlayerMessage::DeselectTeammate(name.into()))),
            ..PlayerUpdate::default()
        }
    }

    fn screen(&self) -> String {
        match &self.state {
            None => String::new(),
            Some(State::Slide(slide, _)) => format!("{:?}", slide.now.position()),
            Some(State::Other(view)) => match view {
                PlayerView::Score { index, .. } => format!("Score {index}"),
                PlayerView::Error { .. } => "Error".into(),
                PlayerView::NameChoose { .. } => "NameChoose".into(),
                PlayerView::Waiting { .. } => "Waiting".into(),
                PlayerView::TeammatePicker { .. } => "TeammatePicker".into(),
                PlayerView::FindTeam { .. } => "FindTeam".into(),
                PlayerView::Summary { .. } => "Summary".into(),
                PlayerView::Slide { .. } => "Slide".into(),
            },
        }
    }

    /// Whether the question on screen has the player's answer.
    pub fn has_answered(&self) -> bool {
        self.on_slide().is_some_and(Slide::has_answer)
    }
}

impl State {
    fn view(&self) -> PlayerView {
        match self {
            Self::Slide(slide, score) => {
                let (index, count) = slide.place();
                PlayerView::Slide {
                    index,
                    count,
                    score: *score,
                    slide: slide.view(),
                }
            }
            Self::Other(view) => view.clone(),
        }
    }

    fn on_slide(&self) -> Option<&Slide> {
        match self {
            Self::Slide(slide, _) => Some(slide),
            Self::Other(_) => None,
        }
    }

    /// Which slide the game is on, or has the scores of, and how many there are.
    fn place(&self) -> Option<(u32, u32)> {
        match self {
            Self::Slide(slide, _) => Some(slide.place()),
            Self::Other(PlayerView::Score { index, count, .. }) => Some((*index, *count)),
            Self::Other(_) => None,
        }
    }

    /// Whether a game that ends from here shows a podium on the host's screen: when the last
    /// slide had no scores, like a poll, or the quiz was ended early.
    fn ends_on_podium(&self, score: Option<PlayerStanding>, config: &Value) -> bool {
        let Some((index, count)) = self.place() else {
            return false;
        };
        // The last scores were the podium. Those between two questions were not.
        if self.on_slide().is_none() && index + 1 == count {
            return false;
        }
        // Nobody gets one for nothing, which a leader without points gives away.
        score.is_some_and(|score| score.position > 0 || score.points > 0)
            && config["slides"]
                .as_array()
                .is_some_and(|slides| slides.iter().any(is_worth_points))
    }
}

/// Whether a slide of the quiz gives points.
fn is_worth_points(slide: &Value) -> bool {
    slide.as_object().is_some_and(|slide| {
        slide
            .values()
            .any(|body| body["points_awarded"].as_u64().is_some_and(|points| points > 0))
    })
}

fn asking() -> State {
    State::Other(PlayerView::NameChoose {
        sending: true,
        error: None,
    })
}

fn name_request(name: &str) -> String {
    as_newcomer(IncomingUnassignedMessage::NameRequest(name.into()))
}
