//! A game as its host sees it, on the screen everyone looks at.

use std::cmp::Reverse;

use fuiz_protocol::{
    HostScreen, IncomingHostMessage, SyncMessage, UpdateMessage,
    game::{self, AutoAdvanceStatus, MetainfoMessage, PlayerResponse, Presentation, SummaryMessage, TeamRoster},
};
use serde::Serialize;
use serde_json::Value;

use crate::{
    message::{Message, as_host},
    slide::Slide,
    view::HostView,
};

/// Names and their points, best first.
pub type Standings = Vec<(String, u64)>;

/// What the game is at.
#[allow(clippy::large_enum_variant)] // There is only ever one.
#[derive(Debug, Clone, PartialEq)]
enum State {
    /// A slide.
    Slide(Slide),
    /// Anything else, just as it is shown.
    Other(HostView),
}

/// The podium to show ahead of the summary, as the quiz ended without one.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct ClosingPodium {
    /// Everyone's points, best first.
    pub standings: Standings,
    /// The slide the quiz ended on.
    pub index: usize,
    /// How many it has.
    pub count: usize,
}

/// How long a part of a slide lasts.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct Timer {
    /// In milliseconds, or `None` when that is up to the host
    pub lasts: Option<u64>,
}

/// Who answered what on a slide.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct Responses {
    /// The slide, unless the game has moved on since they were asked for.
    pub index: Option<usize>,
    /// Everyone's answers.
    pub list: Vec<PlayerResponse<String>>,
}

/// What came of something. Whatever is `None` has not changed.
#[derive(Debug, Clone, Default, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[allow(clippy::struct_excessive_bools)]
pub struct HostUpdate {
    /// What to show from now on.
    pub view: Option<HostView>,
    /// What the server calls that screen. It goes along with a "Next", so that a second press, made
    /// before the new screen was there, doesn't skip that one.
    pub screen: Option<HostScreen>,
    /// Whether that is another slide, or another part of it, than before.
    pub moved: bool,
    /// The time starts anew.
    pub timer: Option<Timer>,
    /// The podium ahead of the summary.
    pub podium: Option<ClosingPodium>,
    /// How the game looks.
    pub presentation: Option<Presentation<String>>,
    /// Whether nobody else can join.
    pub locked: Option<bool>,
    /// Whether the game is played in teams.
    pub team_mode: Option<bool>,
    /// The teams are there now.
    pub teams_formed: bool,
    /// Who is on each team.
    pub rosters: Option<Vec<TeamRoster<String>>>,
    /// Whether the game moves on by itself.
    pub auto_advance: Option<AutoAdvanceStatus>,
    /// Who answered what.
    pub responses: Option<Responses>,

    /// Who this host is, to be told to the server on coming back.
    pub remember: Option<String>,
    /// The code has gone to another game, which this is not the host of.
    pub not_ours: bool,
    /// Nobody has played yet, so answers kept under this code are another game's.
    pub fresh: bool,
    /// The server has nothing more to say, and the connection can go.
    pub over: bool,
}

/// The host's side of a game.
#[derive(Debug, Clone, Default)]
pub struct Host {
    state: Option<State>,
    /// The scores as last shown.
    standings: Standings,
    /// The slide whose answers were asked for last.
    asked: Option<usize>,
    /// The screen that was last left. While it is still up, the press hasn't come through yet.
    left: Option<HostScreen>,
}

impl Host {
    /// The host of a game that hasn't said anything yet.
    pub fn new() -> Self {
        Self::default()
    }

    /// What is on screen, if anything is yet.
    pub fn view(&self) -> Option<HostView> {
        Some(self.state.as_ref()?.view())
    }

    /// A new connection to the same game. The last "Next" may never have arrived, so it can be
    /// pressed again.
    pub fn reconnect(&mut self) {
        self.left = None;
    }

    /// Takes in what the server says, as it said it. Anything unheard of changes nothing.
    pub fn receive(&mut self, text: &str) -> HostUpdate {
        let mut update = HostUpdate::default();
        let Some(message) = Message::read(text) else {
            return update;
        };
        let up = self.on_slide();
        let next = match message {
            Message::Sync(SyncMessage::Slide(all)) => {
                let slide = Slide::new(all, up);
                update.timer = timer(&slide);
                Some(State::Slide(slide))
            }
            Message::Update(UpdateMessage::Slide(news)) => Slide::after(up, news).map(|slide| {
                // One more answer doesn't start the time again.
                if up.is_none_or(|up| up.now.position() != slide.now.position()) {
                    update.timer = timer(&slide);
                }
                State::Slide(slide)
            }),
            Message::Sync(SyncMessage::Game(message)) => self.synced(message, &mut update),
            Message::Update(UpdateMessage::Game(message)) => self.updated(message, &mut update),
        };
        if let Some(next) = next {
            update.podium = self.podium_before(&next);
            let before = self.screen();
            self.state = Some(next);
            update.view = self.view();
            update.screen = self.screen();
            update.moved = update.screen != before;
        }
        update
    }

    /// What is on screen after hearing all about where the game is, if that is about a screen.
    fn synced(&mut self, message: game::SyncMessage<String, Value, Value>, update: &mut HostUpdate) -> Option<State> {
        match message {
            game::SyncMessage::WaitingScreen(names) => {
                update.fresh = true;
                return Some(lobby(names));
            }
            game::SyncMessage::TeamDisplay(teams) => return Some(self.teams(teams, update)),
            game::SyncMessage::Leaderboard {
                index,
                count,
                leaderboard,
            } => {
                return Some(State::Other(HostView::Leaderboard {
                    index,
                    count,
                    leaderboard,
                }));
            }
            game::SyncMessage::Summary(summary) => return end(summary, update),
            game::SyncMessage::Metainfo(MetainfoMessage::Host {
                locked,
                teams,
                auto_advance,
            }) => {
                update.locked = Some(locked);
                update.team_mode = Some(teams);
                update.auto_advance = Some(auto_advance);
            }
            game::SyncMessage::Presentation(presentation) => update.presentation = Some(presentation),
            // Only players are told these.
            game::SyncMessage::WaitingCount(_)
            | game::SyncMessage::Score { .. }
            | game::SyncMessage::Metainfo(MetainfoMessage::Player { .. })
            | game::SyncMessage::NotAllowed
            | game::SyncMessage::FindTeam(_)
            | game::SyncMessage::TeammatePicker { .. }
            | game::SyncMessage::Recap(_) => {}
        }
        None
    }

    /// What is on screen after something new, if that is about a screen.
    fn updated(
        &mut self,
        message: game::UpdateMessage<String, Value, Value>,
        update: &mut HostUpdate,
    ) -> Option<State> {
        match message {
            game::UpdateMessage::PlayerJoined(name) => {
                // Someone whose connection dropped joins again under the name still listed.
                let mut names = self.lobby();
                names.retain(|other| *other != name);
                names.push(name);
                return Some(lobby(names));
            }
            game::UpdateMessage::PlayerLeft(name) => {
                let mut names = self.lobby();
                if let Some(at) = names.iter().position(|other| *other == name) {
                    names.remove(at);
                }
                return Some(lobby(names));
            }
            game::UpdateMessage::TeamDisplay(teams) => return Some(self.teams(teams, update)),
            game::UpdateMessage::Leaderboard { leaderboard } => {
                let (index, count) = self.state.as_ref().and_then(State::place).unwrap_or((0, 1));
                return Some(State::Other(HostView::Leaderboard {
                    index,
                    count,
                    leaderboard,
                }));
            }
            game::UpdateMessage::Summary(summary) => return end(summary, update),
            game::UpdateMessage::PlayerResponses(list) => {
                let index = self.asked.filter(|asked| self.results_index() == Some(*asked));
                update.responses = Some(Responses { index, list });
            }
            game::UpdateMessage::TeamRosters(rosters) => update.rosters = Some(rosters),
            game::UpdateMessage::AutoAdvance(status) => update.auto_advance = Some(status),
            game::UpdateMessage::IdAssign(id) => update.remember = Some(id.to_string()),
            // Only someone joining to play is told these.
            game::UpdateMessage::NameChoose
            | game::UpdateMessage::NameAssign(_)
            | game::UpdateMessage::CannotJoin(_) => update.not_ours = true,
            game::UpdateMessage::NameError(_)
            | game::UpdateMessage::Kicked
            | game::UpdateMessage::Score { .. }
            | game::UpdateMessage::FindTeam(_)
            | game::UpdateMessage::Teammates(_)
            | game::UpdateMessage::TeammateSelected { .. }
            | game::UpdateMessage::TeammateSuggestions { .. }
            | game::UpdateMessage::TeammateDeselected { .. }
            | game::UpdateMessage::RecapEntry(_) => {}
        }
        None
    }

    fn teams(&mut self, teams: Vec<String>, update: &mut HostUpdate) -> State {
        // Said here too, as a host who reloads hears which mode it is only after this.
        update.team_mode = Some(true);
        update.teams_formed = true;
        // This is still the lobby to the server, but the screen did change.
        self.left = None;
        lobby(teams)
    }

    fn on_slide(&self) -> Option<&Slide> {
        self.state.as_ref()?.on_slide()
    }

    fn lobby(&self) -> Vec<String> {
        match &self.state {
            Some(State::Other(HostView::Lobby { names })) => names.clone(),
            _ => Vec::new(),
        }
    }

    /// The podium to show ahead of `next`, if the game ends without everyone having seen the last
    /// scores. Coming back to a finished game shows none.
    fn podium_before(&mut self, next: &State) -> Option<ClosingPodium> {
        let (results, options) = match next {
            State::Other(HostView::Leaderboard { leaderboard, .. }) => {
                self.standings.clone_from(&leaderboard.current);
                return None;
            }
            State::Other(HostView::Summary { results, options, .. }) => (results, options),
            _ => return None,
        };
        let (index, count) = self.state.as_ref()?.place()?;
        // Scores between two questions are no podium, when the quiz is ended on them.
        if self.on_slide().is_none() && index + 1 == count {
            return None;
        }
        let standings = final_standings(results, &self.standings);
        if options["no_leaderboard"] == true || standings.first().is_none_or(|(_, points)| *points == 0) {
            return None;
        }
        Some(ClosingPodium {
            standings,
            index,
            count,
        })
    }

    /// The screen that is up.
    pub fn screen(&self) -> Option<HostScreen> {
        Some(match self.state.as_ref()? {
            State::Slide(slide) => HostScreen::Slide(slide.now.position()),
            State::Other(HostView::Slide { .. }) => return None,
            State::Other(HostView::Lobby { .. }) => HostScreen::Lobby,
            State::Other(HostView::Leaderboard { index, .. }) => HostScreen::Leaderboard { index: *index },
            State::Other(HostView::Summary { .. }) => HostScreen::Summary,
        })
    }

    /// The slide whose results are up. This is the one moment to ask who answered what: every
    /// answer is in, and the server still knows whose it is.
    pub fn results_index(&self) -> Option<usize> {
        self.on_slide()
            .filter(|slide| slide.now.has_results())
            .map(Slide::index)
    }

    /// Whether a question has been finished, without which there are no results to end on.
    pub fn has_results(&self) -> bool {
        let place = self.state.as_ref().and_then(State::place);
        place.is_some_and(|(index, _)| index > 0 || self.on_slide().is_none_or(|slide| slide.now.has_results()))
    }

    /// Whether "Next" does anything: not in an empty lobby, nor a second time on the same screen.
    pub fn can_advance(&self) -> bool {
        let empty = matches!(&self.state, Some(State::Other(HostView::Lobby { names })) if names.is_empty());
        let screen = self.screen();
        !empty && screen.is_some() && self.left != screen
    }

    /// Moves on from the screen that is up. Call [`Host::advanced`] once this has been sent.
    pub fn next(&self) -> Option<String> {
        self.screen()
            .filter(|_| self.can_advance())
            .map(|screen| as_host(IncomingHostMessage::Next(screen)))
    }

    /// The last [`Host::next`] was sent.
    pub fn advanced(&mut self) {
        self.left = self.screen();
    }

    /// Asks who answered what on the slide whose results are up.
    pub fn request_responses(&mut self) -> String {
        self.asked = self.results_index();
        as_host(IncomingHostMessage::RequestResponses)
    }

    /// Asks who is on each team. The server always answers this.
    pub fn request_team_rosters(&self) -> String {
        as_host(IncomingHostMessage::RequestTeamRosters)
    }

    /// Ends the quiz where it is.
    pub fn end(&self) -> String {
        as_host(IncomingHostMessage::End)
    }

    /// Lets nobody else in, or does again.
    pub fn lock(&self, locked: bool) -> String {
        as_host(IncomingHostMessage::Lock(locked))
    }

    /// Removes a player.
    pub fn kick(&self, name: &str) -> String {
        as_host(IncomingHostMessage::Kick(name.into()))
    }

    /// Has the game move on by itself, or stops that.
    pub fn auto_advance(&self, running: bool) -> String {
        as_host(IncomingHostMessage::AutoAdvance(running))
    }
}

/// How long this part of a slide lasts. The results last until the host moves on, without saying.
fn timer(slide: &Slide) -> Option<Timer> {
    (!slide.now.has_results()).then(|| Timer { lasts: slide.lasts() })
}

fn lobby(names: Vec<String>) -> State {
    State::Other(HostView::Lobby { names })
}

fn end(summary: SummaryMessage<Value, Value>, update: &mut HostUpdate) -> Option<State> {
    let SummaryMessage::Host {
        stats,
        player_count,
        results,
        team_mapping,
        config,
        options,
    } = summary
    else {
        return None;
    };
    update.over = true;
    Some(State::Other(HostView::Summary {
        stats,
        player_count,
        results,
        team_mapping,
        config,
        options,
    }))
}

impl State {
    fn view(&self) -> HostView {
        match self {
            Self::Slide(slide) => {
                let (index, count) = slide.now.place();
                HostView::Slide {
                    index,
                    count,
                    slide: slide.view(),
                }
            }
            Self::Other(view) => view.clone(),
        }
    }

    fn on_slide(&self) -> Option<&Slide> {
        match self {
            Self::Slide(slide) => Some(slide),
            Self::Other(_) => None,
        }
    }

    /// Which slide the game is on, or has the scores of, and how many there are.
    fn place(&self) -> Option<(usize, usize)> {
        match self {
            Self::Slide(slide) => Some(slide.now.place()),
            Self::Other(HostView::Leaderboard { index, count, .. }) => Some((*index, *count)),
            Self::Other(_) => None,
        }
    }
}

/// The final standings, from everyone's points on every slide. Those come in no particular order,
/// so ties keep the order of the last scores shown, which is also the order on players' phones.
fn final_standings(results: &[(String, Vec<u64>)], last: &Standings) -> Standings {
    let place = |name: &String| last.iter().position(|(other, _)| other == name).unwrap_or(last.len());
    let mut standings: Standings = results
        .iter()
        .map(|(name, points)| (name.clone(), points.iter().sum()))
        .collect();
    standings.sort_by_cached_key(|(name, points)| (Reverse(*points), place(name), name.to_lowercase(), name.clone()));
    standings
}
