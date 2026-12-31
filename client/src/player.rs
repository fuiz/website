//! A game as one of its players sees it.

use fuiz_protocol::{
    IncomingPlayerMessage, IncomingUnassignedMessage, SyncMessage, TextOrMedia, UpdateMessage,
    game::{self, JoinError, MetainfoMessage, Presentation, ScoreMessage, SummaryMessage},
    slides::{self, Kind, multiple_choice, order},
};
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::{
    message::{Message, as_newcomer, as_player},
    slide::Slide,
    view::{Answer, NameProblem, Picker, PlayerView, Problem, RecapChoice, RecapEntry},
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
    index: usize,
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
    /// Reads what was kept, unless that was something else.
    fn read(kept: &str) -> Option<Self> {
        // By way of a `Value`, as messages are, so that the download has the code for only that.
        Self::deserialize(&serde_json::from_str::<Value>(kept).ok()?).ok()
    }

    fn write(&self) -> String {
        serde_json::to_string(self).unwrap_or_default()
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

/// What came of something. Whatever is `None` has not changed.
#[derive(Debug, Clone, Default, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct PlayerUpdate {
    /// What to show from now on.
    pub view: Option<PlayerView>,
    /// How the game looks.
    pub presentation: Option<Presentation<String>>,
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
    /// Who this player is, to be told to the server on coming back.
    pub remember: Option<String>,
    /// The answer to keep, to be given to [`Player::new`] after a restart.
    pub keep_answer: Option<String>,
    /// The one that was kept has no more use.
    pub forget_answer: bool,
    /// How many milliseconds until the server has something new to say, if it is known.
    pub due: Option<u64>,
    /// This is a game that goes on, so results kept under its code are another one's.
    pub joined: bool,
    /// The server has nothing more to say, and the connection can go.
    pub over: bool,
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

    /// What is on screen, if anything is yet.
    pub fn view(&self) -> Option<PlayerView> {
        Some(self.state.as_ref()?.view())
    }

    /// Whether the server has said what to show since the last connection.
    pub fn is_settled(&self) -> bool {
        self.settled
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

    /// The connection was good when the last answer went out.
    pub fn trust_answer(&mut self) {
        if !self.behind {
            self.unsure = false;
        }
    }

    /// There is no reaching the game.
    pub fn give_up(&mut self) {
        self.state = Some(State::Other(PlayerView::Error {
            problem: Problem::Connection,
        }));
    }

    /// Takes in what the server says, as it said it. Anything unheard of changes nothing.
    pub fn receive(&mut self, text: &str, now: f64) -> PlayerUpdate {
        let mut update = PlayerUpdate::default();
        let Some(message) = Message::read(text) else {
            return update;
        };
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
        if let Some(slide) = next.as_ref().and_then(State::on_slide) {
            update.due = slide.lasts().filter(|left| *left > 0);
        }
        if let Some(next) = next {
            let shown = self.state.replace(next);
            self.arrive(shown.as_ref(), known.as_ref(), now, &mut update);
            update.view = self.view();
        }
        update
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
            game::SyncMessage::WaitingCount(player_count) => PlayerView::Waiting { player_count },
            game::SyncMessage::FindTeam(team) => self.in_team(team, update)?,
            game::SyncMessage::TeammatePicker {
                max_selection,
                selected,
            } => PlayerView::TeammatePicker(Picker {
                max_selection,
                selected,
                ..Picker::default()
            }),
            game::SyncMessage::Score { index, count, score } => self.scores((index, count), score, known),
            game::SyncMessage::Summary(summary) => Self::end(summary, known, update)?,
            game::SyncMessage::NotAllowed => Self::out(Problem::Ended, update),
            game::SyncMessage::Presentation(presentation) => {
                update.presentation = Some(presentation);
                return None;
            }
            game::SyncMessage::Metainfo(MetainfoMessage::Player { score, show_answers }) => {
                self.points = score;
                update.show_answers = Some(show_answers);
                return None;
            }
            game::SyncMessage::Recap(entries) => {
                let before = std::mem::take(&mut self.recap);
                // The server doesn't know what the slides looked like.
                let seen = |new: game::RecapEntry<String>| match before.iter().find(|old| old.told.index == new.index) {
                    Some(old) => RecapEntry {
                        told: new,
                        ..old.clone()
                    },
                    None => new.into(),
                };
                self.recap = entries.into_iter().map(seen).collect();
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
                    error: Some(NameProblem::Refused(problem)),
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
                Self::out(Problem::Kicked, update)
            }
            game::UpdateMessage::CannotJoin(reason) => {
                let problem = match reason {
                    JoinError::MaximumPlayers => Problem::Full,
                    JoinError::Locked => Problem::Locked,
                    JoinError::Other => Problem::Other,
                };
                Self::out(problem, update)
            }
            game::UpdateMessage::Score { score } => {
                let place = known.and_then(State::place).unwrap_or((0, 1));
                self.scores(place, score, known)
            }
            game::UpdateMessage::RecapEntry(told) => {
                let entry = RecapEntry::seen(told, known.and_then(State::on_slide));
                self.recap.retain(|other| other.told.index != entry.told.index);
                self.recap.push(entry);
                self.recap.sort_by_key(|entry| entry.told.index);
                update.recap = Some(self.recap.clone());
                return None;
            }
            game::UpdateMessage::Teammates(names) => {
                update.teammates = Some(names);
                return None;
            }
            game::UpdateMessage::FindTeam(team) => self.in_team(team, update)?,
            game::UpdateMessage::TeammateSelected { name } => {
                let mut picker = known?.picker()?.clone();
                if !picker.selected.contains(&name) {
                    picker.selected.push(name);
                }
                PlayerView::TeammatePicker(Picker {
                    suggestions: Vec::new(),
                    not_found: false,
                    ..picker
                })
            }
            game::UpdateMessage::TeammateSuggestions { suggestions } => PlayerView::TeammatePicker(Picker {
                not_found: suggestions.is_empty(),
                suggestions,
                ..known?.picker()?.clone()
            }),
            game::UpdateMessage::TeammateDeselected { name } => {
                let mut picker = known?.picker()?.clone();
                picker.selected.retain(|other| *other != name);
                PlayerView::TeammatePicker(picker)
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

    fn out(problem: Problem, update: &mut PlayerUpdate) -> PlayerView {
        update.over = true;
        PlayerView::Error { problem }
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
        update.over = true;
        // Coming back to a game that is over, the podium has been and gone.
        update.podium = Some(match known {
            Some(state) if state.ends_on_podium(score.as_ref(), &config) => Podium::Starts,
            Some(_) => Podium::None,
            None => Podium::MayBeOn,
        });
        Some(PlayerView::Summary { score, points, config })
    }

    fn scores(
        &self,
        (index, count): (usize, usize),
        standing: Option<ScoreMessage>,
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
            self.unsure = false;
        }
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
        let mut update = PlayerUpdate::default();
        let Some(slide) = self.on_slide_mut() else {
            return update;
        };
        let Some(message) = slide.give(answer).map(as_player) else {
            return update;
        };
        self.sent = Some(message.clone());
        // Sent now, it would count for whatever question the game has got to meanwhile. Nor is it
        // kept until it goes out: after a restart it would pass for sent.
        self.held = self.held || self.behind;
        self.keep_answer(now);
        if !self.held {
            update.keep_answer = self.kept.as_ref().map(OwnAnswer::write);
            update.send = Some(message);
        }
        update.view = self.view();
        update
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
        PlayerUpdate {
            view: self.view(),
            send: Some(name_request(name)),
            ..PlayerUpdate::default()
        }
    }

    /// Names the screen, so a new one can be told from an update to this one.
    pub fn screen(&self) -> String {
        match &self.state {
            None => String::new(),
            Some(State::Slide(slide, _)) => format!("{:?}", slide.now.position()),
            Some(State::Other(view)) => match view {
                PlayerView::Score { index, .. } => format!("Score {index}"),
                PlayerView::Error { .. } => "Error".into(),
                PlayerView::NameChoose { .. } => "NameChoose".into(),
                PlayerView::Waiting { .. } => "Waiting".into(),
                PlayerView::TeammatePicker(_) => "TeammatePicker".into(),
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
                let (index, count) = slide.now.place();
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
    fn place(&self) -> Option<(usize, usize)> {
        match self {
            Self::Slide(slide, _) => Some(slide.now.place()),
            Self::Other(PlayerView::Score { index, count, .. }) => Some((*index, *count)),
            Self::Other(_) => None,
        }
    }

    fn picker(&self) -> Option<&Picker> {
        match self {
            Self::Other(PlayerView::TeammatePicker(picker)) => Some(picker),
            _ => None,
        }
    }

    /// Whether a game that ends from here shows a podium on the host's screen: when the last
    /// slide had no scores, like a poll, or the quiz was ended early.
    fn ends_on_podium(&self, score: Option<&ScoreMessage>, config: &Value) -> bool {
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

/// Asks the server who is called something like this.
pub fn search_teammate(query: &str) -> String {
    as_player(IncomingPlayerMessage::SearchTeammate(query.into()))
}

/// Takes someone off the list of wanted teammates.
pub fn deselect_teammate(name: &str) -> String {
    as_player(IncomingPlayerMessage::DeselectTeammate(name.into()))
}

impl RecapEntry {
    /// An entry with what its slide looked like, if the results of that are still up.
    fn seen(told: game::RecapEntry<String>, up: Option<&Slide>) -> Self {
        let mut entry = Self::from(told);
        match up.filter(|up| up.index() == entry.told.index).map(|up| &*up.now) {
            Some(slides::SyncMessage::MultipleChoice(multiple_choice::SyncMessage::AnswersResults {
                answers,
                results,
                ..
            })) => {
                let choice =
                    |(content, result): (&TextOrMedia<String>, &multiple_choice::AnswerChoiceResult)| RecapChoice {
                        content: content.clone(),
                        correct: result.correct,
                    };
                entry.choices = Some(answers.iter().zip(results).map(choice).collect());
            }
            Some(slides::SyncMessage::Order(order::SyncMessage::AnswersResults { answers, shown, .. })) => {
                entry.symbols = Some(symbols(shown, answers));
            }
            _ => {}
        }
        entry
    }
}

/// The symbol each item, now in the right order, had while players were sorting them: its place
/// back then. Someone looking for "the green one" finds it under the same symbol.
fn symbols(shown: &[String], right: &[String]) -> Vec<usize> {
    let mut left: Vec<Option<&String>> = shown.iter().map(Some).collect();
    let found: Option<Vec<usize>> = right
        .iter()
        .map(|item| {
            let at = left.iter().position(|other| *other == Some(item))?;
            left[at] = None;
            Some(at)
        })
        .collect();
    found.unwrap_or_else(|| (0..right.len()).collect())
}
