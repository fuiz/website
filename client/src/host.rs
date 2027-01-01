//! A game as its host sees it, on the screen everyone looks at.

use std::cmp::Reverse;

use fuiz_protocol::{
    HostScreen, IncomingHostMessage, SyncMessage, UpdateMessage,
    game::{self, MetainfoMessage, SummaryMessage},
};
use fuiz_quiz::options::{Options, Presentation};
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::{
    Happened,
    message::{Ignored, Message, as_host},
    quiz::Quiz,
    slide::Slide,
    told::{name_of, standings},
    version,
    view::{AutoAdvanceStatus, HostView, PlayerResponse, PlayerResult, Standing, TeamRoster},
};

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
    pub standings: Vec<Standing>,
    /// The slide the quiz ended on.
    pub index: u32,
    /// How many it has.
    pub count: u32,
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
    pub index: Option<u32>,
    /// Everyone's answers.
    pub list: Vec<PlayerResponse>,
}

/// What came of something, for the app to do all of: show, remember, send and tell. Whatever is
/// `None` has not changed.
#[derive(Debug, Clone, Default, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[allow(clippy::struct_excessive_bools)]
pub struct HostUpdate {
    /// What to show from now on. The next two come along with it.
    pub view: Option<HostView>,
    /// Names that screen, so a new one can be told from something new on this one.
    pub screen: Option<String>,
    /// Whether a question has been finished, without which there are no results to end on.
    pub has_results: Option<bool>,
    /// Whether that is another slide, or another part of it, than before.
    pub moved: bool,
    /// Whether "Next" does anything: not in an empty lobby, nor a second time on the same screen.
    pub can_advance: Option<bool>,
    /// The time starts anew.
    pub timer: Option<Timer>,
    /// The podium ahead of the summary.
    pub podium: Option<ClosingPodium>,
    /// How the game looks.
    pub presentation: Option<Presentation>,
    /// Whether nobody else can join.
    pub locked: Option<bool>,
    /// Whether the game is played in teams.
    pub team_mode: Option<bool>,
    /// The teams are there now.
    pub teams_formed: bool,
    /// Who is playing, team by team.
    pub rosters: Option<Vec<TeamRoster>>,
    /// Whether the game moves on by itself.
    pub auto_advance: Option<AutoAdvanceStatus>,
    /// Who answered what.
    pub responses: Option<Responses>,

    /// What to send to the server, now.
    pub send: Option<String>,
    /// What to tell the [`Connection`](crate::Connection) after that, in this order.
    pub tell: Vec<Happened>,
    /// Who this host is, to be told to the server on coming back.
    pub remember: Option<String>,
    /// The code has gone to another game, which this is not the host of.
    pub not_ours: bool,
    /// Nobody has played yet, so answers kept under this code are another game's.
    pub fresh: bool,
    /// Nothing came of it, for this reason.
    pub ignored: Option<Ignored>,
}

/// The host's side of a game.
#[derive(Debug, Clone, Default)]
pub struct Host {
    state: Option<State>,
    /// The scores as last shown.
    standings: Vec<Standing>,
    /// The slide whose answers were asked for last.
    asked: Option<u32>,
    /// The screen that was last left. While it is still up, the press hasn't come through yet.
    left: Option<HostScreen>,
}

impl Host {
    /// The host of a game that hasn't said anything yet.
    pub fn new() -> Self {
        Self::default()
    }

    /// What is on screen, if anything is yet. Updates say when that changes, so this is for an app
    /// that has to draw it all over again.
    pub fn view(&self) -> Option<HostView> {
        Some(self.state.as_ref()?.view())
    }

    /// A new connection to the same game. The last "Next" may never have arrived, so it can be
    /// pressed again.
    pub fn reconnect(&mut self) -> HostUpdate {
        self.left = None;
        HostUpdate {
            can_advance: Some(self.can_advance()),
            ..HostUpdate::default()
        }
    }

    /// Takes in what the server says, as it said it. Anything unheard of changes nothing.
    pub fn receive(&mut self, text: &str) -> HostUpdate {
        let mut update = match Message::read(text) {
            Some(Message::Update(UpdateMessage::Game(game::UpdateMessage::Version(server)))) => {
                return HostUpdate {
                    tell: version::check(&server),
                    ..HostUpdate::default()
                };
            }
            Some(message) => self.take_in(message),
            None => HostUpdate {
                ignored: Some(Ignored::NotUnderstood),
                ..HostUpdate::default()
            },
        };
        update.tell.push(Happened::Heard {
            // A host is shown something right away, and can ask when nothing comes.
            settled: true,
            due: None,
            over: update.not_ours || matches!(update.view, Some(HostView::Summary { .. })),
        });
        update
    }

    fn take_in(&mut self, message: Message) -> HostUpdate {
        let mut update = HostUpdate::default();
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
        let Some(next) = next else { return update };
        update.podium = self.podium_before(&next);
        let before = self.screen();
        self.state = Some(next);
        HostUpdate {
            view: self.view(),
            screen: self.screen().map(name_of),
            has_results: Some(self.has_results()),
            moved: self.screen() != before,
            can_advance: Some(self.can_advance()),
            ..update
        }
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
            } => return Some(scores((index as u32, count as u32), leaderboard)),
            game::SyncMessage::Summary(summary) => return end(summary),
            game::SyncMessage::Metainfo(MetainfoMessage::Host {
                locked,
                teams,
                auto_advance,
            }) => {
                update.locked = Some(locked);
                update.team_mode = Some(teams);
                update.auto_advance = Some(auto_advance.into());
            }
            game::SyncMessage::Presentation(presentation) => update.presentation = Some(presentation.into()),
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
                let place = self.state.as_ref().and_then(State::place).unwrap_or((0, 1));
                return Some(scores(place, leaderboard));
            }
            game::UpdateMessage::Summary(summary) => return end(summary),
            game::UpdateMessage::PlayerResponses(list) => {
                let index = self.asked.filter(|asked| self.results_index() == Some(*asked));
                let list = list.into_iter().map(Into::into).collect();
                update.responses = Some(Responses { index, list });
            }
            game::UpdateMessage::TeamRosters(rosters) => {
                update.rosters = Some(rosters.into_iter().map(Into::into).collect());
            }
            game::UpdateMessage::AutoAdvance(status) => update.auto_advance = Some(status.into()),
            game::UpdateMessage::IdAssign(id) => update.remember = Some(id.to_string()),
            // Only someone joining to play is told these.
            game::UpdateMessage::NameChoose
            | game::UpdateMessage::NameAssign(_)
            | game::UpdateMessage::CannotJoin(_) => update.not_ours = true,
            // The version is dealt with by now, and the others are for players.
            game::UpdateMessage::Version(_)
            | game::UpdateMessage::NameError(_)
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
            State::Other(HostView::Leaderboard { current, .. }) => {
                self.standings.clone_from(current);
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
        let has_none = options.as_ref().is_some_and(|options| options.no_leaderboard);
        if has_none || standings.first().is_none_or(|leader| leader.points == 0) {
            return None;
        }
        Some(ClosingPodium {
            standings,
            index,
            count,
        })
    }

    /// What the server calls the screen that is up. It goes along with a "Next", so that a second
    /// press, made before the new screen was there, doesn't skip that one.
    fn screen(&self) -> Option<HostScreen> {
        Some(match self.state.as_ref()? {
            State::Slide(slide) => HostScreen::Slide(slide.now.position()),
            State::Other(HostView::Slide { .. }) => return None,
            State::Other(HostView::Lobby { .. }) => HostScreen::Lobby,
            State::Other(HostView::Leaderboard { index, .. }) => HostScreen::Leaderboard { index: *index as usize },
            State::Other(HostView::Summary { .. }) => HostScreen::Summary,
        })
    }

    /// The slide whose results are up.
    fn results_index(&self) -> Option<u32> {
        self.on_slide()
            .filter(|slide| slide.now.has_results())
            .map(Slide::index)
    }

    fn has_results(&self) -> bool {
        let place = self.state.as_ref().and_then(State::place);
        place.is_some_and(|(index, _)| index > 0 || self.on_slide().is_none_or(|slide| slide.now.has_results()))
    }

    /// Whether "Next" does anything, as updates say when that changes.
    pub fn can_advance(&self) -> bool {
        let empty = matches!(&self.state, Some(State::Other(HostView::Lobby { names })) if names.is_empty());
        let screen = self.screen();
        !empty && screen.is_some() && self.left != screen
    }

    /// Moves on from the screen that is up.
    #[allow(clippy::should_implement_trait)] // It is a button.
    pub fn next(&mut self) -> HostUpdate {
        let Some(screen) = self.screen().filter(|_| self.can_advance()) else {
            return HostUpdate {
                ignored: Some(Ignored::OutOfPlace),
                ..HostUpdate::default()
            };
        };
        self.left = Some(screen);
        HostUpdate {
            can_advance: Some(false),
            tell: vec![Happened::Asked],
            ..say(IncomingHostMessage::Next(screen))
        }
    }

    /// Asks who answered what on the slide that is up. Its results are the one moment for that: every
    /// answer is in, and the server still knows whose it is.
    pub fn request_responses(&mut self) -> HostUpdate {
        self.asked = self.results_index();
        say(IncomingHostMessage::RequestResponses)
    }

    /// Asks who is playing, and on which team. The server always answers this, so it also does for
    /// [`Step::CheckIn`](crate::Step::CheckIn).
    pub fn request_team_rosters(&self) -> HostUpdate {
        say(IncomingHostMessage::RequestTeamRosters)
    }

    /// Ends the quiz where it is.
    pub fn end(&self) -> HostUpdate {
        HostUpdate {
            tell: vec![Happened::Asked],
            ..say(IncomingHostMessage::End)
        }
    }

    /// Lets nobody else in, or does again.
    pub fn lock(&self, locked: bool) -> HostUpdate {
        say(IncomingHostMessage::Lock(locked))
    }

    /// Removes a player.
    pub fn kick(&self, name: &str) -> HostUpdate {
        say(IncomingHostMessage::Kick(name.into()))
    }

    /// Has the game move on by itself, or stops that.
    pub fn auto_advance(&self, running: bool) -> HostUpdate {
        say(IncomingHostMessage::AutoAdvance(running))
    }
}

/// An update that only has the server told something.
fn say(message: IncomingHostMessage) -> HostUpdate {
    HostUpdate {
        send: Some(as_host(message)),
        ..HostUpdate::default()
    }
}

/// How long this part of a slide lasts. The results last until the host moves on, without saying.
fn timer(slide: &Slide) -> Option<Timer> {
    (!slide.now.has_results()).then(|| Timer { lasts: slide.lasts() })
}

fn lobby(names: Vec<String>) -> State {
    State::Other(HostView::Lobby { names })
}

fn scores((index, count): (u32, u32), leaderboard: game::LeaderboardMessage<String>) -> State {
    let (current, prior) = standings(leaderboard);
    State::Other(HostView::Leaderboard {
        index,
        count,
        current,
        prior,
    })
}

fn end(summary: SummaryMessage<Value, Value>) -> Option<State> {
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
    Some(State::Other(HostView::Summary {
        stats: stats.into_iter().map(Into::into).collect(),
        player_count: player_count as u32,
        results: results.into_iter().map(Into::into).collect(),
        team_mapping: team_mapping.into_iter().map(Into::into).collect(),
        config: Quiz::from(&config),
        options: Options::deserialize(&options).ok(),
    }))
}

impl State {
    fn view(&self) -> HostView {
        match self {
            Self::Slide(slide) => {
                let (index, count) = slide.place();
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
    fn place(&self) -> Option<(u32, u32)> {
        match self {
            Self::Slide(slide) => Some(slide.place()),
            Self::Other(HostView::Leaderboard { index, count, .. }) => Some((*index, *count)),
            Self::Other(_) => None,
        }
    }
}

/// The final standings, from everyone's points on every slide. Those come in no particular order,
/// so ties keep the order of the last scores shown, which is also the order on players' phones.
fn final_standings(results: &[PlayerResult], last: &[Standing]) -> Vec<Standing> {
    let place = |name: &String| last.iter().position(|other| other.name == *name).unwrap_or(last.len());
    let mut standings: Vec<Standing> = results
        .iter()
        .map(|result| Standing {
            name: result.name.clone(),
            points: result.points.iter().sum(),
        })
        .collect();
    standings.sort_by_cached_key(|Standing { name, points }| {
        (Reverse(*points), place(name), name.to_lowercase(), name.clone())
    });
    standings
}
