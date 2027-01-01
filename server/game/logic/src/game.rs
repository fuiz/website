//! Core game logic and state management
//!
//! This module contains the main game struct and logic for managing
//! a Fuiz game session, including player management, question flow,
//! scoring, team formation, and real-time communication with all
//! connected participants.

use std::fmt::Debug;

use fuiz_protocol::game as protocol;
pub use fuiz_protocol::{
    HostScreen, IncomingGhostMessage, IncomingHostMessage, IncomingMessage, IncomingPlayerMessage,
    IncomingUnassignedMessage,
    game::{AutoAdvanceStatus, JoinError, MetainfoMessage, NextAdvance},
    slides::SlidePosition,
};
use fuiz_quiz::SlideConfig;
use itertools::Itertools;
use serde::{Deserialize, Serialize};

use super::{
    AlarmMessage, Fuiz,
    leaderboard::{HostSummary, Leaderboard, ScoreMessage},
    names::Names,
    recap::{RecapEntry, SlideRecap},
    session::TunnelFinder,
    slides::multiple_choice,
    teams::{self, TeamManager},
    watcher::{Id, ValueKind, Watchers},
};
use crate::{
    options::{NameStyle, Options, TeamOptions},
    slides::{
        brainstorm,
        common::Playable,
        free_text, info_slide, order, pin, poll, scale, slider,
        state::{CurrentSlide, ScheduleMessageFn, SlideAction, SlideState},
        type_answer,
    },
    tick::Tick,
    watcher::Value,
};

mod auto_advance;
mod connections;
mod host_reports;
mod joining;

pub use auto_advance::AutoAdvanceAlarm;
use auto_advance::PendingAutoAdvance;

/// Represents the current phase or state of the game
///
/// The game progresses through different states, from waiting for players
/// to join, through individual questions, to showing results and completion.
#[derive(Debug, Clone)]
#[cfg_attr(feature = "serializable", derive(Serialize, Deserialize))]
pub enum State {
    /// Waiting screen showing current players before the game starts
    WaitingScreen,
    /// Team formation screen (only shown in team games)
    TeamDisplay,
    /// Currently displaying a specific slide/question
    Slide(Box<CurrentSlide>),
    /// Showing the leaderboard after a question (with index)
    Leaderboard(usize),
    /// Game has completed
    Done,
}

/// The state a slide starts from under these options.
fn start_slide(options: &Options, slide: &SlideConfig) -> SlideState {
    let mut state = slide.to_state();
    state.set_ignore_speed(options.ignore_speed);
    state
}

/// What is new about the game, for those who are in it.
pub type UpdateMessage<'a> = protocol::UpdateMessage<&'a str, &'a Fuiz, &'a Options>;

/// All there is to the game, for those who have just connected.
pub type SyncMessage<'a> = protocol::SyncMessage<&'a str, &'a Fuiz, &'a Options>;

/// How the game went, for the end of it.
pub type SummaryMessage<'a> = protocol::SummaryMessage<&'a Fuiz, &'a Options>;

/// The scores and what they were before.
pub type LeaderboardMessage<'a> = protocol::LeaderboardMessage<&'a str>;

/// What one player answered.
pub type PlayerResponse<'a> = protocol::PlayerResponse<&'a str>;

/// Who is in one team.
pub type TeamRoster<'a> = protocol::TeamRoster<&'a str>;

/// One of a team.
pub type TeamMember<'a> = protocol::TeamMember<&'a str>;

/// The main game session struct
///
/// This struct represents a complete Fuiz game session, managing all
/// aspects of the game including participant connections, question flow,
/// scoring, team management, and real-time communication.
#[cfg_attr(feature = "serializable", derive(Serialize, Deserialize))]
pub struct Game {
    /// The Fuiz configuration containing all questions and settings
    fuiz_config: Fuiz,
    /// Manager for all connected participants (players, hosts, unassigned)
    pub watchers: Watchers,
    /// Name assignments and validation for players
    names: Names,
    /// Scoring and leaderboard management
    leaderboard: Leaderboard,
    /// Current phase/state of the game
    pub state: State,
    /// Game configuration options
    options: Options,
    /// Whether the game is locked to new participants
    locked: bool,
    /// Team formation and management (if teams are enabled)
    team_manager: Option<TeamManager<NameStyle>>,
    /// Whether auto-advance is on. Starts from the options; the host switches
    /// it from then on, and it holds until they switch it again.
    #[cfg_attr(feature = "serializable", serde(default))]
    auto_advance_running: bool,
    /// Bumped every time the host switches auto-advance, so an
    /// [`AutoAdvanceAlarm`] scheduled before the latest switch is recognizable
    /// as stale.
    #[cfg_attr(feature = "serializable", serde(default))]
    auto_advance_epoch: u64,
    /// The most recently scheduled auto-advance, for the host's countdown.
    #[cfg_attr(feature = "serializable", serde(default))]
    auto_advance_pending: Option<PendingAutoAdvance>,
    /// Every finished slide that asked something, in the order played, for
    /// the players' recaps.
    #[cfg_attr(feature = "serializable", serde(default))]
    recap: Vec<SlideRecap>,
}

impl Debug for Game {
    /// Custom debug implementation that avoids printing large amounts of data
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("Game")
            .field("fuiz", &self.fuiz_config)
            .finish_non_exhaustive()
    }
}

/// Whether a message is one that this kind of participant can send.
fn may_send(sender: ValueKind, message: &IncomingMessage) -> bool {
    matches!(
        (message, sender),
        (IncomingMessage::Host(_), ValueKind::Host)
            | (IncomingMessage::Player(_), ValueKind::Player)
            | (IncomingMessage::Unassigned(_), ValueKind::Unassigned)
    )
}

/// Outcome of a reconnection attempt via [`Game::update_session`].
///
/// Returned rather than swallowed so callers cannot silently no-op when the
/// watcher is gone (e.g. after a kick); they must decide what to do with a
/// [`Reconnect::NotFound`].
#[must_use]
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Reconnect {
    /// The watcher still existed and was re-synced to the current state.
    Reclaimed,
    /// No watcher held this id; the caller should admit a fresh participant.
    NotFound,
}

// Convenience methods
impl Game {
    /// Sets the current game state
    ///
    /// # Arguments
    ///
    /// * `game_state` - The new state to transition to
    fn set_state(&mut self, game_state: State) {
        self.state = game_state;
    }

    /// Gets the score information for a specific watcher
    ///
    /// # Arguments
    ///
    /// * `watcher_id` - The ID of the watcher to get score for
    ///
    /// # Returns
    ///
    /// Score information if the watcher has a score, otherwise `None`
    fn score(&self, watcher_id: Id) -> Option<ScoreMessage> {
        self.leaderboard.score(self.leaderboard_id(watcher_id))
    }

    /// Gets the leaderboard ID for a player (team ID if in team mode, player ID otherwise)
    ///
    /// In team games, this returns the team ID so that team scores are tracked.
    /// In individual games, this returns the player ID directly.
    ///
    /// # Arguments
    ///
    /// * `player_id` - The player's individual ID
    ///
    /// # Returns
    ///
    /// The ID to use for leaderboard tracking (team or individual)
    pub fn leaderboard_id(&self, player_id: Id) -> Id {
        match &self.team_manager {
            Some(team_manager) => team_manager.get_team(player_id).unwrap_or(player_id),
            None => player_id,
        }
    }

    /// One finished slide from `player`'s side.
    ///
    /// In a team game the team scores on its earliest answer, so every member
    /// is shown that one, whoever gave it, and the verdict agrees with the
    /// points.
    fn recap_entry<'a>(&'a self, recap: &'a SlideRecap, player: Id, points: Option<u64>) -> RecapEntry<'a> {
        let answerer = self
            .team_manager
            .as_ref()
            .and_then(|team_manager| Some((team_manager.get_team(player)?, team_manager.team_members(player)?)))
            .and_then(|(team, members)| {
                members
                    .into_iter()
                    // Where the answers of members since removed are kept.
                    .chain([team])
                    .filter_map(|member| recap.answers.get(&member).map(|given| (given.answered_at, member)))
                    .min()
            })
            .map_or(player, |(_, member)| member);
        RecapEntry {
            answered_by: (answerer != player).then(|| self.names.get_name(&answerer)).flatten(),
            ..recap.entry_for(answerer, points)
        }
    }

    /// Tells `player` who else is on their team, if teams have been formed.
    fn send_teammates<F: TunnelFinder>(&self, player: Id, tunnel_finder: F) {
        let Some(members) = self.team_manager.as_ref().and_then(|teams| teams.team_members(player)) else {
            return;
        };
        let names = members
            .into_iter()
            .filter(|member| *member != player)
            .filter_map(|member| self.names.get_name(&member))
            .collect();
        Watchers::send_message(&UpdateMessage::Teammates(names).into(), player, tunnel_finder);
    }

    /// Every finished slide from `player`'s side, for [`SyncMessage::Recap`].
    fn recap_entries(&self, player: Id) -> Vec<RecapEntry<'_>> {
        let leaderboard_id = self.leaderboard_id(player);
        self.recap
            .iter()
            .map(|recap| {
                let points = (!self.options.no_leaderboard).then(|| {
                    self.leaderboard
                        .round_points(recap.index)
                        .iter()
                        .find(|(id, _)| *id == leaderboard_id)
                        .map_or(0, |(_, points)| *points)
                });
                self.recap_entry(recap, player, points)
            })
            .collect()
    }

    /// Sends every player their side of the slide that just finished.
    fn announce_recap_entry<F: TunnelFinder>(&self, recap: &SlideRecap, tunnel_finder: F) {
        let points: rustc_hash::FxHashMap<Id, u64> = if self.options.no_leaderboard {
            rustc_hash::FxHashMap::default()
        } else {
            self.leaderboard.round_points(recap.index).iter().copied().collect()
        };

        self.watchers.announce_with(
            |id, kind| match kind {
                ValueKind::Player => {
                    let points = (!self.options.no_leaderboard)
                        .then(|| points.get(&self.leaderboard_id(id)).copied().unwrap_or(0));
                    Some(UpdateMessage::RecapEntry(self.recap_entry(recap, id, points)).into())
                }
                ValueKind::Host | ValueKind::Unassigned => None,
            },
            tunnel_finder,
        );
    }

    /// Every player's name for [`SyncMessage::WaitingScreen`], in join order.
    ///
    /// Only called on the rare state sync; per-join updates flow as
    /// `PlayerJoined` / `PlayerLeft` events.
    fn waiting_screen_names<F: TunnelFinder>(&self, tunnel_finder: F) -> Vec<&str> {
        self.watchers
            .specific_iter(ValueKind::Player, tunnel_finder)
            .filter_map(|(id, _, _)| self.names.get_name(&id))
            .collect()
    }

    /// Creates a leaderboard message with current and previous standings
    ///
    /// Generates a leaderboard message containing both the current standings
    /// and the previous round's standings for comparison. Player/team IDs
    /// are converted to display names for the client interface.
    ///
    /// # Returns
    ///
    /// A `LeaderboardMessage` with current and prior standings
    fn leaderboard_message(&self) -> LeaderboardMessage<'_> {
        let [current, prior] = self.leaderboard.last_two_scores_descending();

        let id_map = |i| self.names.get_name_or_unknown(&i);

        let id_score_map = |(id, s)| (id_map(id), s);

        LeaderboardMessage {
            current: current.into_iter().map(id_score_map).collect(),
            prior: prior.into_iter().map(id_score_map).collect(),
        }
    }
}

impl Game {
    /// Creates a new game instance with the provided configuration
    ///
    /// Initializes a new Fuiz game session with the given quiz configuration,
    /// game options, and host identifier. Sets up the initial state, scoring
    /// system, name management, and team configuration if teams are enabled.
    ///
    /// # Arguments
    ///
    /// * `fuiz` - The quiz configuration containing questions and settings
    /// * `options` - Game options including team settings, name generation, etc.
    /// * `host_id` - Unique identifier for the game host
    ///
    /// # Returns
    ///
    /// A new Game instance ready to accept players and begin
    ///
    /// # Examples
    ///
    /// ```rust
    /// use fuiz_game::{game::Game, options::Options};
    /// use fuiz_game::Fuiz;
    /// use fuiz_game::watcher::Id;
    /// use fuiz_game::settings::Settings;
    ///
    /// let host_id: Id = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b".parse().unwrap();
    /// let options = Options::default();
    /// let fuiz_config = Fuiz::default();
    /// let game = Game::new(fuiz_config, options, host_id, &Settings::default());
    /// ```
    pub fn new(fuiz: Fuiz, options: Options, host_id: Id, settings: &crate::settings::Settings) -> Self {
        let needs_prefix_index = options.teams.is_some_and(|t| !t.assign_random);
        Self {
            fuiz_config: fuiz,
            watchers: Watchers::with_host_id(host_id, settings.fuiz.max_player_count),
            names: if needs_prefix_index {
                Names::with_prefix_index()
            } else {
                Names::default()
            },
            leaderboard: Leaderboard::default(),
            state: State::WaitingScreen,
            team_manager: options.teams.map(|TeamOptions { size, assign_random }| {
                TeamManager::new(size as usize, assign_random, options.random_names.unwrap_or_default())
            }),
            locked: false,
            auto_advance_running: options.auto_advance.enabled,
            auto_advance_epoch: 0,
            auto_advance_pending: None,
            recap: Vec::new(),
            options,
        }
    }

    /// Starts the game or progresses to the next phase
    ///
    /// This method handles the transition from waiting/team formation to the first slide,
    /// or manages team formation when teams are enabled. It sets up the initial slide
    /// state and begins the question flow.
    ///
    /// # Arguments
    ///
    /// * `schedule_message` - Function to schedule delayed messages for timing
    /// * `tunnel_finder` - Function to find communication tunnels for participants
    ///
    /// # Type Parameters
    ///
    /// * `T` - Type implementing the Tunnel trait for participant communication
    /// * `F` - Function type for finding tunnels by participant ID
    /// * `S` - Function type for scheduling alarm messages
    pub fn play<F: TunnelFinder, S: ScheduleMessageFn>(
        &mut self,
        schedule_message: S,
        tick: impl Tick,
        tunnel_finder: F,
    ) {
        if let Some(slide) = self.fuiz_config.slides.first() {
            if let Some(team_manager) = &mut self.team_manager
                && matches!(self.state, State::WaitingScreen)
            {
                team_manager.finalize(
                    &mut self.watchers,
                    &mut self.names,
                    tick,
                    &tunnel_finder,
                    self.options.profanity,
                );
                self.state = State::TeamDisplay;
                for (player, _, _) in self.watchers.specific_iter(ValueKind::Player, &tunnel_finder) {
                    self.send_teammates(player, &tunnel_finder);
                }
                let team_names = self
                    .team_manager
                    .as_ref()
                    .and_then(TeamManager::team_names)
                    .unwrap_or_default();
                self.watchers.announce_with(
                    |id, kind| {
                        Some(match kind {
                            ValueKind::Player => {
                                UpdateMessage::FindTeam(self.watchers.get_team_name(id).unwrap_or_default()).into()
                            }
                            ValueKind::Host => UpdateMessage::TeamDisplay(team_names.clone()).into(),
                            ValueKind::Unassigned => {
                                return None;
                            }
                        })
                    },
                    &tunnel_finder,
                );
                // To the host both this screen and the one before are the lobby,
                // so `schedule_alarm` doesn't see that the game has moved.
                if let Some((alarm, delay)) = self.auto_advance_alarm() {
                    schedule_message(alarm, delay);
                }
                return;
            }

            let mut current_slide = CurrentSlide {
                index: 0,
                state: start_slide(&self.options, slide),
            };

            current_slide.state.play(
                self.team_manager.as_ref(),
                &self.watchers,
                schedule_message,
                tick,
                tunnel_finder,
                0,
                self.fuiz_config.len(),
            );

            self.set_state(State::Slide(Box::new(current_slide)));
        } else {
            self.announce_summary(tunnel_finder);
        }
    }

    /// Marks the current slide as done and transitions to the next phase
    ///
    /// This method handles the completion of a slide, either advancing to the
    /// leaderboard (if enabled) or directly to the next slide. If all slides
    /// are complete, it announces the game summary.
    ///
    /// # Arguments
    ///
    /// * `schedule_message` - Function to schedule delayed messages for timing
    /// * `tunnel_finder` - Function to find communication tunnels for participants
    ///
    /// # Type Parameters
    ///
    /// * `T` - Type implementing the Tunnel trait for participant communication
    /// * `F` - Function type for finding tunnels by participant ID
    /// * `S` - Function type for scheduling alarm messages
    pub fn finish_slide<F: TunnelFinder, S: ScheduleMessageFn>(
        &mut self,
        schedule_message: S,
        tick: impl Tick,
        tunnel_finder: F,
    ) {
        if let State::Slide(current_slide) = &self.state {
            if let Some(mut recap) = current_slide.state.recap(current_slide.index) {
                recap.number = self.recap.len() + 1;
                self.announce_recap_entry(&recap, &tunnel_finder);
                self.recap.push(recap);
            }

            // Opinion and info slides score nothing, so a standings screen after
            // them would just repeat the previous one, so skip straight ahead.
            if self.options.no_leaderboard || !current_slide.state.awards_points() {
                let next_index = current_slide.index + 1;
                if let Some(next_slide) = self.fuiz_config.slides.get(next_index) {
                    let mut state = start_slide(&self.options, next_slide);

                    state.play(
                        self.team_manager.as_ref(),
                        &self.watchers,
                        schedule_message,
                        tick,
                        &tunnel_finder,
                        next_index,
                        self.fuiz_config.len(),
                    );

                    self.state = State::Slide(Box::new(CurrentSlide {
                        index: next_index,
                        state,
                    }));
                } else {
                    self.announce_summary(tunnel_finder);
                }
            } else {
                self.set_state(State::Leaderboard(current_slide.index));

                let leaderboard_message = self.leaderboard_message();

                self.watchers.announce_with(
                    |watcher_id, watcher_kind| {
                        Some(match watcher_kind {
                            ValueKind::Host => UpdateMessage::Leaderboard {
                                leaderboard: leaderboard_message.clone(),
                            }
                            .into(),
                            ValueKind::Player => UpdateMessage::Score {
                                score: self.score(watcher_id),
                            }
                            .into(),
                            ValueKind::Unassigned => return None,
                        })
                    },
                    tunnel_finder,
                );
            }
        }
    }

    /// Sends the final game summary to all participants
    ///
    /// This method transitions the game to the Done state and sends appropriate
    /// summary messages to hosts and players. Hosts receive detailed statistics
    /// while players receive their individual scores and points breakdown.
    ///
    /// # Arguments
    ///
    /// * `tunnel_finder` - Function to find communication tunnels for participants
    ///
    /// # Type Parameters
    ///
    /// * `T` - Type implementing the Tunnel trait for participant communication
    /// * `F` - Function type for finding tunnels by participant ID
    fn announce_summary<F: TunnelFinder>(&mut self, tunnel_finder: F) {
        self.state = State::Done;

        self.watchers.announce_with(
            |id, vk| match vk {
                ValueKind::Host => Some(
                    UpdateMessage::Summary({
                        let HostSummary {
                            total_players,
                            player_scores,
                            correctness_stats,
                        } = self.leaderboard.host_summary();

                        SummaryMessage::Host {
                            stats: correctness_stats,
                            player_count: total_players,
                            results: player_scores
                                .into_iter()
                                .map(|(id, points)| (self.names.get_name_or_unknown(&id).to_owned(), points))
                                .collect(),
                            team_mapping: self
                                .team_manager
                                .as_ref()
                                .map_or(vec![], |tm| tm.team_assignments(&self.names)),
                            config: &self.fuiz_config,
                            options: &self.options,
                        }
                    })
                    .into(),
                ),
                ValueKind::Player => Some(
                    UpdateMessage::Summary(SummaryMessage::Player {
                        score: if self.options.no_leaderboard {
                            None
                        } else {
                            self.score(id)
                        },
                        points: self
                            .leaderboard
                            .player_summary(self.leaderboard_id(id), !self.options.no_leaderboard),
                        config: &self.fuiz_config,
                    })
                    .into(),
                ),
                ValueKind::Unassigned => None,
            },
            &tunnel_finder,
        );

        // Whoever is still choosing a name has nothing left to join.
        for (_, tunnel, _) in self.watchers.specific_iter(ValueKind::Unassigned, &tunnel_finder) {
            crate::session::Tunnel::send_state(&tunnel, &SyncMessage::NotAllowed.into());
        }
    }

    /// Ends the quiz on the host's word, wherever it has got to.
    ///
    /// The final results cover the slides that ran to their results; the ones
    /// after them, which nobody has seen, stay out of what players are sent.
    fn end<F: TunnelFinder>(&mut self, tick: impl Tick, tunnel_finder: F) {
        let played = match &mut self.state {
            State::Done => return,
            State::WaitingScreen | State::TeamDisplay => 0,
            State::Leaderboard(index) => *index + 1,
            State::Slide(current_slide) => {
                let index = current_slide.index;
                if current_slide.state.in_last_phase() {
                    // The host's "Next" from here is what adds up the scores.
                    let _ = current_slide.state.receive_host_next(
                        &mut self.leaderboard,
                        &self.watchers,
                        self.team_manager.as_ref(),
                        |_, _| {},
                        tick,
                        &tunnel_finder,
                        index,
                        self.fuiz_config.len(),
                    );
                    if let Some(mut recap) = current_slide.state.recap(index) {
                        recap.number = self.recap.len() + 1;
                        self.announce_recap_entry(&recap, &tunnel_finder);
                        self.recap.push(recap);
                    }
                    index + 1
                } else {
                    index
                }
            }
        };

        self.fuiz_config.slides.truncate(played);
        if played > 0 {
            self.announce_summary(tunnel_finder);
            return;
        }

        // Without a single question there are no results to show, and
        // `state_message` says the same to whoever connects later.
        self.state = State::Done;
        for (_, tunnel, kind) in self.watchers.iter_kinds(&tunnel_finder) {
            if kind != ValueKind::Host {
                crate::session::Tunnel::send_state(&tunnel, &SyncMessage::NotAllowed.into());
            }
        }
    }

    /// Marks the game as done and disconnects all players
    ///
    /// This method finalizes the game session by setting the state to Done
    /// and removing all participant sessions, effectively ending the game.
    ///
    /// # Arguments
    ///
    /// * `tunnel_finder` - Function to find communication tunnels for participants
    ///
    /// # Type Parameters
    ///
    /// * `T` - Type implementing the Tunnel trait for participant communication
    /// * `F` - Function type for finding tunnels by participant ID
    pub fn mark_as_done<F: TunnelFinder>(&mut self, tunnel_finder: F) {
        self.state = State::Done;

        let watchers = self
            .watchers
            .vec(&tunnel_finder)
            .iter()
            .map(|(x, _, _)| *x)
            .collect_vec();

        for watcher in watchers {
            Watchers::remove_watcher_session(watcher, &tunnel_finder);
        }
    }

    /// Tells a participant how the game looks, ahead of their first screen.
    fn send_presentation<F: TunnelFinder>(&self, watcher: Id, tunnel_finder: F) {
        Watchers::send_state(
            &SyncMessage::Presentation(self.options.presentation.to_message()).into(),
            watcher,
            tunnel_finder,
        );
    }

    /// Sends metadata information to a player about the game
    ///
    /// This method sends game options and player-specific information like
    /// current score and whether answers will be shown after questions.
    ///
    /// # Arguments
    ///
    /// * `watcher` - ID of the player to send metadata to
    /// * `tunnel_finder` - Function to find communication tunnels for participants
    ///
    /// # Type Parameters
    ///
    /// * `T` - Type implementing the Tunnel trait for participant communication
    /// * `F` - Function type for finding tunnels by participant ID
    fn update_player_with_options<F: TunnelFinder>(&self, watcher: Id, tunnel_finder: F) {
        Watchers::send_state(
            &SyncMessage::Metainfo(MetainfoMessage::Player {
                score: self.score(watcher).map_or(0, |x| x.points),
                show_answers: self.options.show_answers,
            })
            .into(),
            watcher,
            tunnel_finder,
        );
    }

    // Network

    /// The host-facing screen currently displayed, used to validate an
    /// incoming [`IncomingHostMessage::Next`] against the live game state.
    fn current_host_screen(&self) -> HostScreen {
        match &self.state {
            State::WaitingScreen | State::TeamDisplay => HostScreen::Lobby,
            State::Slide(current_slide) => HostScreen::Slide(current_slide.state.host_position(current_slide.index)),
            State::Leaderboard(index) => HostScreen::Leaderboard { index: *index },
            State::Done => HostScreen::Summary,
        }
    }

    /// Handles incoming messages from participants
    ///
    /// This method processes all incoming messages from participants, validates
    /// that messages are appropriate for the sender's role, and routes them to
    /// the correct handlers based on the current game state.
    ///
    /// # Arguments
    ///
    /// * `watcher_id` - ID of the participant sending the message
    /// * `message` - The incoming message to process
    /// * `schedule_message` - Function to schedule delayed messages for timing
    /// * `tunnel_finder` - Function to find communication tunnels for participants
    ///
    /// # Type Parameters
    ///
    /// * `T` - Type implementing the Tunnel trait for participant communication
    /// * `F` - Function type for finding tunnels by participant ID
    /// * `S` - Function type for scheduling alarm messages
    pub fn receive_message<F: TunnelFinder, S: ScheduleMessageFn>(
        &mut self,
        watcher_id: Id,
        message: IncomingMessage,
        schedule_message: S,
        tick: impl Tick,
        tunnel_finder: F,
    ) {
        let Some(watcher_kind) = self.watchers.get_watcher_value_ref(watcher_id).map(Value::kind) else {
            return;
        };

        if !may_send(watcher_kind, &message) {
            return;
        }

        // Ignore a "Next" whose screen the game has already advanced past,
        // e.g. a double-click issued before the new screen rendered. Acting on
        // it would advance the slide twice (skipping the answering window).
        if let IncomingMessage::Host(IncomingHostMessage::Next(screen)) = &message
            && *screen != self.current_host_screen()
        {
            return;
        }

        let before = (self.current_host_screen(), self.auto_advance_running);
        let mut scheduled = None;
        self.handle_message(
            watcher_id,
            message,
            |alarm, delay| scheduled = Some((alarm, delay)),
            tick,
            &tunnel_finder,
        );
        self.schedule_alarm(before, scheduled, schedule_message, tick, &tunnel_finder);
    }

    /// Acts on a message [`Self::receive_message`] has already validated.
    fn handle_message<F: TunnelFinder, S: ScheduleMessageFn>(
        &mut self,
        watcher_id: Id,
        message: IncomingMessage,
        schedule_message: S,
        tick: impl Tick,
        tunnel_finder: F,
    ) {
        match message {
            // The page behind this has been waiting on the name form since before
            // the lock, so it needs telling like anyone who arrives after it.
            IncomingMessage::Unassigned(_) if self.locked => {
                Watchers::send_message(
                    &UpdateMessage::CannotJoin(JoinError::Locked).into(),
                    watcher_id,
                    tunnel_finder,
                );
            }
            IncomingMessage::Host(IncomingHostMessage::End) => {
                self.end(tick, tunnel_finder);
            }
            IncomingMessage::Host(IncomingHostMessage::Next(_)) => {
                self.advance(schedule_message, tick, tunnel_finder);
            }
            IncomingMessage::Host(IncomingHostMessage::Lock(lock_state)) => {
                self.locked = lock_state;
            }
            IncomingMessage::Host(IncomingHostMessage::AutoAdvance(running)) => {
                if running == self.auto_advance_running {
                    return;
                }
                self.auto_advance_running = running;
                self.auto_advance_epoch += 1;
                if let Some((alarm, delay)) = self.auto_advance_alarm() {
                    schedule_message(alarm, delay);
                }
            }
            IncomingMessage::Host(IncomingHostMessage::Kick(target_name)) => {
                if let Some(target_id) = self.names.get_id(&target_name) {
                    self.kick_watcher(target_id, &tunnel_finder);
                    // They may have been the one everybody was waiting for.
                    if let State::Slide(current_slide) = &self.state
                        && current_slide.state.is_waiting_for_nobody(&self.watchers)
                    {
                        self.advance(schedule_message, tick, tunnel_finder);
                    } else if matches!(self.state, State::Slide(_) | State::Leaderboard(_)) {
                        // Their name and their answer may be on the host's screen right now.
                        Watchers::send_state(
                            &self.state_message(tick.now(), watcher_id, ValueKind::Host, &tunnel_finder),
                            watcher_id,
                            &tunnel_finder,
                        );
                    }
                }
            }
            IncomingMessage::Host(IncomingHostMessage::RequestResponses) => {
                self.send_player_responses(watcher_id, &tunnel_finder);
            }
            IncomingMessage::Host(IncomingHostMessage::RequestTeamRosters) => {
                self.send_team_rosters(watcher_id, &tunnel_finder);
            }
            IncomingMessage::Unassigned(IncomingUnassignedMessage::NameRequest(s))
                if self.options.random_names.is_none() =>
            {
                if let Err(e) = self.assign_player_name(watcher_id, &s, tick.now(), &tunnel_finder) {
                    Watchers::send_message(&UpdateMessage::NameError(e.into()).into(), watcher_id, tunnel_finder);
                }
            }
            IncomingMessage::Player(IncomingPlayerMessage::SearchTeammate(query)) => {
                self.handle_search_teammate(watcher_id, &query, &tunnel_finder);
            }
            IncomingMessage::Player(IncomingPlayerMessage::DeselectTeammate(name)) => {
                self.handle_deselect_teammate(watcher_id, &name, &tunnel_finder);
            }
            message => {
                if let State::Slide(current_slide) = &mut self.state
                    && let SlideAction::Next { schedule_message } = current_slide.state.receive_message(
                        &mut self.leaderboard,
                        &self.watchers,
                        self.team_manager.as_ref(),
                        schedule_message,
                        tick,
                        watcher_id,
                        &tunnel_finder,
                        message,
                        current_slide.index,
                        self.fuiz_config.len(),
                    )
                {
                    self.finish_slide(schedule_message, tick, tunnel_finder);
                }
            }
        }
    }

    /// Moves past the current screen. What the host's "Next" does, and what
    /// an [`AutoAdvanceAlarm`] does on the host's behalf.
    fn advance<F: TunnelFinder, S: ScheduleMessageFn>(
        &mut self,
        schedule_message: S,
        tick: impl Tick,
        tunnel_finder: F,
    ) {
        match &mut self.state {
            State::WaitingScreen | State::TeamDisplay => {
                self.play(schedule_message, tick, &tunnel_finder);
            }
            State::Slide(current_slide) => {
                if let SlideAction::Next { schedule_message } = current_slide.state.receive_host_next(
                    &mut self.leaderboard,
                    &self.watchers,
                    self.team_manager.as_ref(),
                    schedule_message,
                    tick,
                    &tunnel_finder,
                    current_slide.index,
                    self.fuiz_config.len(),
                ) {
                    self.finish_slide(schedule_message, tick, tunnel_finder);
                }
            }
            State::Leaderboard(index) => {
                let next_index = *index + 1;
                if let Some(slide) = self.fuiz_config.slides.get(next_index) {
                    let mut state = start_slide(&self.options, slide);

                    state.play(
                        self.team_manager.as_ref(),
                        &self.watchers,
                        schedule_message,
                        tick,
                        &tunnel_finder,
                        next_index,
                        self.fuiz_config.len(),
                    );

                    self.set_state(State::Slide(Box::new(CurrentSlide {
                        index: next_index,
                        state,
                    })));
                } else {
                    self.announce_summary(&tunnel_finder);
                }
            }
            State::Done => {
                self.mark_as_done(tunnel_finder);
            }
        }
    }

    /// Handles scheduled alarm messages for timed game events
    ///
    /// This method processes alarm messages that were scheduled to trigger
    /// game state transitions at specific times, such as moving from question
    /// display to answer acceptance or from answers to results.
    ///
    /// # Arguments
    ///
    /// * `message` - The alarm message to process
    /// * `schedule_message` - Function to schedule delayed messages for timing
    /// * `tunnel_finder` - Function to find communication tunnels for participants
    ///
    /// # Type Parameters
    ///
    /// * `T` - Type implementing the Tunnel trait for participant communication
    /// * `F` - Function type for finding tunnels by participant ID
    /// * `S` - Function type for scheduling alarm messages
    pub fn receive_alarm<F: TunnelFinder, S: ScheduleMessageFn>(
        &mut self,
        message: &AlarmMessage,
        schedule_message: S,
        tick: impl Tick,
        tunnel_finder: F,
    ) {
        let before = (self.current_host_screen(), self.auto_advance_running);
        let mut scheduled = None;
        self.handle_alarm(
            message,
            |alarm, delay| scheduled = Some((alarm, delay)),
            tick,
            &tunnel_finder,
        );
        self.schedule_alarm(before, scheduled, schedule_message, tick, &tunnel_finder);
    }

    /// Acts on an alarm for [`Self::receive_alarm`].
    fn handle_alarm<F: TunnelFinder, S: ScheduleMessageFn>(
        &mut self,
        message: &AlarmMessage,
        schedule_message: S,
        tick: impl Tick,
        tunnel_finder: F,
    ) {
        let slide_index = match message {
            AlarmMessage::AutoAdvance(AutoAdvanceAlarm { screen, epoch }) => {
                if self.auto_advance_running
                    && *epoch == self.auto_advance_epoch
                    && *screen == self.current_host_screen()
                {
                    self.advance(schedule_message, tick, tunnel_finder);
                }
                return;
            }
            AlarmMessage::MultipleChoice(multiple_choice::AlarmMessage { index, to: _ })
            | AlarmMessage::TypeAnswer(type_answer::AlarmMessage { index, to: _ })
            | AlarmMessage::Order(order::AlarmMessage { index, to: _ })
            | AlarmMessage::Slider(slider::AlarmMessage { index, to: _ })
            | AlarmMessage::Scale(scale::AlarmMessage { index, to: _ })
            | AlarmMessage::Poll(poll::AlarmMessage { index, to: _ })
            | AlarmMessage::Pin(pin::AlarmMessage { index, to: _ })
            | AlarmMessage::FreeText(free_text::AlarmMessage { index, to: _ })
            | AlarmMessage::Brainstorm(brainstorm::AlarmMessage { index, to: _ })
            | AlarmMessage::InfoSlide(info_slide::AlarmMessage { index, to: _ }) => *index,
        };

        match &mut self.state {
            State::Slide(current_slide) if current_slide.index == slide_index => {
                if let SlideAction::Next { schedule_message } = current_slide.state.receive_alarm(
                    &mut self.leaderboard,
                    &self.watchers,
                    self.team_manager.as_ref(),
                    schedule_message,
                    tick,
                    &tunnel_finder,
                    message,
                    current_slide.index,
                    self.fuiz_config.len(),
                ) {
                    self.finish_slide(schedule_message, tick, tunnel_finder);
                }
            }
            _ => (),
        }
    }

    /// Returns the message necessary to synchronize a participant's state
    ///
    /// This method generates the appropriate synchronization message based on
    /// the current game state and the participant's role. It ensures that
    /// newly connected or reconnecting participants receive the correct view
    /// of the current game state.
    ///
    /// # Arguments
    ///
    /// * `watcher_id` - ID of the participant to synchronize
    /// * `watcher_kind` - Type of participant (host, player, unassigned)
    /// * `tunnel_finder` - Function to find communication tunnels for participants
    ///
    /// # Returns
    ///
    /// A `SyncMessage` containing the current state information appropriate for the participant
    ///
    /// # Type Parameters
    ///
    /// * `T` - Type implementing the Tunnel trait for participant communication
    /// * `F` - Function type for finding tunnels by participant ID
    pub fn state_message<F: TunnelFinder>(
        &self,
        now: crate::time::Timestamp,
        watcher_id: Id,
        watcher_kind: ValueKind,
        tunnel_finder: F,
    ) -> super::SyncMessage<'_> {
        match &self.state {
            State::WaitingScreen => match &self.team_manager {
                Some(team_manager)
                    if !team_manager.is_random_assignments() && matches!(watcher_kind, ValueKind::Player) =>
                {
                    let selected: Vec<&str> = team_manager
                        .get_preferences(watcher_id)
                        .unwrap_or_default()
                        .iter()
                        .filter_map(|id| self.names.get_name(id))
                        .collect();
                    SyncMessage::TeammatePicker {
                        max_selection: team_manager.optimal_size.saturating_sub(1),
                        selected,
                    }
                    .into()
                }
                // Only the host is told who has joined; everyone else is told
                // how many, matching where `PlayerJoined` is announced.
                _ if matches!(watcher_kind, ValueKind::Host) => {
                    SyncMessage::WaitingScreen(self.waiting_screen_names(tunnel_finder)).into()
                }
                _ => SyncMessage::WaitingCount(self.watchers.specific_count(ValueKind::Player)).into(),
            },
            State::TeamDisplay => match watcher_kind {
                ValueKind::Player => {
                    SyncMessage::FindTeam(self.watchers.get_team_name(watcher_id).unwrap_or_default()).into()
                }
                _ => SyncMessage::TeamDisplay(
                    self.team_manager
                        .as_ref()
                        .and_then(teams::TeamManager::team_names)
                        .unwrap_or_default(),
                )
                .into(),
            },
            State::Leaderboard(index) => match watcher_kind {
                ValueKind::Host | ValueKind::Unassigned => SyncMessage::Leaderboard {
                    index: *index,
                    count: self.fuiz_config.len(),
                    leaderboard: self.leaderboard_message(),
                }
                .into(),
                ValueKind::Player => SyncMessage::Score {
                    index: *index,
                    count: self.fuiz_config.len(),
                    score: self.score(watcher_id),
                }
                .into(),
            },
            State::Slide(current_slide) => current_slide.state.state_message(
                now,
                watcher_id,
                watcher_kind,
                self.team_manager.as_ref(),
                tunnel_finder,
                current_slide.index,
                self.fuiz_config.len(),
            ),
            State::Done => match watcher_kind {
                ValueKind::Host => SyncMessage::Summary({
                    let HostSummary {
                        total_players,
                        player_scores,
                        correctness_stats,
                    } = self.leaderboard.host_summary();
                    SummaryMessage::Host {
                        stats: correctness_stats,
                        player_count: total_players,
                        results: player_scores
                            .into_iter()
                            .map(|(id, points)| (self.names.get_name_or_unknown(&id).to_owned(), points))
                            .collect(),
                        team_mapping: self
                            .team_manager
                            .as_ref()
                            .map_or(vec![], |tm| tm.team_assignments(&self.names)),
                        config: &self.fuiz_config,
                        options: &self.options,
                    }
                })
                .into(),
                ValueKind::Player if self.fuiz_config.slides.is_empty() => SyncMessage::NotAllowed.into(),
                ValueKind::Player => SyncMessage::Summary(SummaryMessage::Player {
                    score: if self.options.no_leaderboard {
                        None
                    } else {
                        self.score(watcher_id)
                    },
                    points: self
                        .leaderboard
                        .player_summary(self.leaderboard_id(watcher_id), !self.options.no_leaderboard),
                    config: &self.fuiz_config,
                })
                .into(),
                ValueKind::Unassigned => SyncMessage::NotAllowed.into(),
            },
        }
    }
}

#[cfg(test)]
mod room_tests;

#[cfg(test)]
#[cfg_attr(coverage_nightly, coverage(off))]
mod tests;
