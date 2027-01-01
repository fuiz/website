//! Multiple choice question implementation
//!
//! This module implements the multiple choice question type for Fuiz games.
//! Multiple choice questions present a question followed by several answer
//! options, allowing players to select one correct answer. The module handles
//! timing, scoring, answer validation, and result presentation.

pub use fuiz_protocol::slides::multiple_choice::{AnswerChoiceResult, AnswerMode, Phase, PossiblyHidden};
use fuiz_protocol::slides::{Question, multiple_choice as protocol};
use fuiz_quiz::Media;
use fuiz_quiz::multiple_choice::credit;
pub use fuiz_quiz::multiple_choice::{AnswerChoice, SlideConfig};
use std::time::Duration;

use crate::tick::Tick;
use crate::time::Timestamp;
use itertools::Itertools;
use rustc_hash::FxHashMap;
#[cfg(feature = "serializable")]
use serde::{Deserialize, Serialize};

use crate::{
    leaderboard::Leaderboard,
    session::TunnelFinder,
    slides::state::{ScheduleMessageFn, SlideAction},
    teams::TeamManager,
    watcher::{Id, ValueKind, Watchers},
};

use super::{
    super::game::IncomingPlayerMessage,
    common::{
        ANSWER_GRACE, AnswerHandler, PhasedSlide, Playable, ProceedFromSlideIntoSlide, QuestionReceiveMessage,
        SlideCore, SlideStateManager, SlideTimer, get_answered_count, impl_slide_core,
    },
};

impl super::common::Phase for Phase {
    fn next(self) -> Option<Self> {
        match self {
            Self::Unstarted => Some(Self::Question),
            Self::Question => Some(Self::Answers),
            Self::Answers => Some(Self::AnswersResults),
            Self::AnswersResults => None,
        }
    }
}

/// Runtime state for a multiple choice question during gameplay
///
/// This struct maintains the dynamic state of a multiple choice question
/// as it progresses through its phases, tracking player responses,
/// timing information, and current presentation state.
#[derive(Debug, Clone)]
#[cfg_attr(feature = "serializable", derive(Serialize, Deserialize))]
pub struct State {
    /// The configuration this state was created from
    config: SlideConfig,

    // Runtime State
    /// Stores player answers along with the timestamp when they were submitted
    user_answers: FxHashMap<Id, (Vec<usize>, Timestamp)>,
    /// Shared runtime core: slide phase, answer-start timestamp, live-answered tally.
    /// `serde(flatten)` keeps these fields at the top level of the wire format.
    #[cfg_attr(feature = "serializable", serde(flatten))]
    core: SlideCore<Phase>,
}

impl Playable for SlideConfig {
    type State = State;

    fn to_state(&self) -> State {
        State {
            config: self.clone(),
            user_answers: FxHashMap::default(),
            core: SlideCore::default(),
        }
    }
}

/// What is new, for those who follow the slide.
pub type UpdateMessage<'a> = protocol::UpdateMessage<&'a str>;

/// All there is to the slide, for those who have just connected.
pub type SyncMessage<'a> = protocol::SyncMessage<&'a str>;

/// Scheduled phase-transition alarm for multiple-choice slides.
pub type AlarmMessage = ProceedFromSlideIntoSlide<Phase>;

impl_slide_core!(State, Phase);

impl AnswerHandler<Vec<usize>> for State {
    fn user_answers(&self) -> &FxHashMap<Id, (Vec<usize>, Timestamp)> {
        &self.user_answers
    }

    fn user_answers_mut(&mut self) -> &mut FxHashMap<Id, (Vec<usize>, Timestamp)> {
        &mut self.user_answers
    }

    fn is_correct_answer(&self, answer: &Vec<usize>) -> bool {
        self.score_multiplier(answer) > 0.0
    }

    fn score_multiplier(&self, answer: &Vec<usize>) -> f64 {
        credit(answer, &self.config.right(), self.config.answer_mode)
    }

    fn describe_answer(&self, answer: &Vec<usize>) -> String {
        self.config.describe(answer)
    }

    fn question_text(&self) -> &str {
        &self.config.title
    }

    fn is_graded(&self) -> bool {
        true
    }

    fn explanation(&self) -> Option<&str> {
        self.config.explanation.as_deref()
    }

    fn describe_correct_answer(&self) -> Option<String> {
        self.config.describe_right()
    }

    fn recap_choices(&self) -> Option<Vec<AnswerChoice>> {
        Some(self.config.answers.clone())
    }

    fn max_points(&self) -> u64 {
        self.config.points_awarded
    }

    fn time_limit(&self) -> Option<Duration> {
        self.config.time_limit
    }

    fn answers_count_message(count: usize) -> crate::UpdateMessage<'static> {
        UpdateMessage::AnswersCount(count).into()
    }

    fn send_answers_results<F: TunnelFinder>(&mut self, watchers: &Watchers, tunnel_finder: F) {
        if self.change_state(Phase::Answers, Phase::AnswersResults) {
            let answer_count = self.per_index_answer_counts();
            watchers.announce(
                &UpdateMessage::AnswersResults {
                    answers: self.config.answers.iter().map(|a| a.content.to_message()).collect_vec(),
                    results: self
                        .config
                        .answers
                        .iter()
                        .enumerate()
                        .map(|(i, a)| AnswerChoiceResult {
                            correct: a.correct,
                            count: *answer_count.get(&i).unwrap_or(&0),
                        })
                        .collect_vec(),
                    answer_mode: self.config.answer_mode,
                    explanation: self.config.explanation.as_deref(),
                }
                .into(),
                tunnel_finder,
            );
        }
    }
}

impl PhasedSlide<Vec<usize>> for State {
    fn enter_phase<F: TunnelFinder, S: ScheduleMessageFn>(
        &mut self,
        phase: Phase,
        team_manager: Option<&TeamManager<crate::options::NameStyle>>,
        watchers: &Watchers,
        schedule_message: S,
        tick: impl Tick,
        tunnel_finder: F,
        index: usize,
        count: usize,
    ) {
        match phase {
            Phase::Unstarted => {
                self.announce_slide(
                    team_manager,
                    watchers,
                    schedule_message,
                    tick,
                    tunnel_finder,
                    index,
                    count,
                );
            }
            Phase::Question => {
                if !self.change_state(Phase::Unstarted, Phase::Question) {
                    return;
                }

                self.start_timer_at(tick.now());

                watchers.announce(
                    &UpdateMessage::QuestionAnnouncement(Question {
                        index,
                        count,
                        question: &self.config.title,
                        media: self.config.media.as_ref().map(Media::to_message),
                        duration: self.config.introduce_question,
                    })
                    .into(),
                    &tunnel_finder,
                );
                if let Some(duration) = self.config.introduce_question {
                    if duration.is_zero() {
                        self.enter_phase(
                            Phase::Answers,
                            team_manager,
                            watchers,
                            schedule_message,
                            tick,
                            tunnel_finder,
                            index,
                            count,
                        );
                    } else {
                        schedule_message(
                            AlarmMessage {
                                index,
                                to: Phase::Answers,
                            }
                            .into(),
                            duration,
                        );
                    }
                }
            }
            Phase::Answers => {
                if !self.change_state(Phase::Question, Phase::Answers) {
                    return;
                }
                self.start_timer_at(tick.now());
                self.reserve_for_players(watchers.specific_count(ValueKind::Player));

                watchers.announce_with(
                    |id, kind| match kind {
                        ValueKind::Host | ValueKind::Player => Some(
                            UpdateMessage::AnswersAnnouncement {
                                duration: self.config.time_limit,
                                answers: self.get_answers_for_player(
                                    id,
                                    kind,
                                    team_manager.map_or(1, |tm| tm.alive_team_size(id, &tunnel_finder)),
                                    team_manager.map_or(0, |tm| tm.alive_team_index(id, &tunnel_finder)),
                                    team_manager.is_some(),
                                ),
                                answer_mode: self.config.answer_mode,
                            }
                            .into(),
                        ),
                        ValueKind::Unassigned => None,
                    },
                    &tunnel_finder,
                );

                if let Some(time_limit) = self.config.time_limit {
                    schedule_message(
                        AlarmMessage {
                            index,
                            to: Phase::AnswersResults,
                        }
                        .into(),
                        time_limit + ANSWER_GRACE,
                    );
                }
            }
            Phase::AnswersResults => {
                self.send_answers_results(watchers, tunnel_finder);
            }
        }
    }
}

impl State {
    /// Announces the upcoming question's type and scoring (the `Unstarted`
    /// phase), then auto-advances to the question after `introduce_slide`:
    /// immediately if zero, never if `None` (host-paced).
    fn announce_slide<F: TunnelFinder, S: ScheduleMessageFn>(
        &mut self,
        team_manager: Option<&TeamManager<crate::options::NameStyle>>,
        watchers: &Watchers,
        schedule_message: S,
        tick: impl Tick,
        tunnel_finder: F,
        index: usize,
        count: usize,
    ) {
        self.start_timer_at(tick.now());
        watchers.announce(
            &UpdateMessage::SlideAnnouncement {
                index,
                count,
                points_awarded: self.config.points_awarded,
                duration: self.config.introduce_slide,
                answer_mode: self.config.answer_mode,
            }
            .into(),
            &tunnel_finder,
        );
        match self.config.introduce_slide {
            Some(duration) if duration.is_zero() => self.enter_phase(
                Phase::Question,
                team_manager,
                watchers,
                schedule_message,
                tick,
                tunnel_finder,
                index,
                count,
            ),
            Some(duration) => schedule_message(
                AlarmMessage {
                    index,
                    to: Phase::Question,
                }
                .into(),
                duration,
            ),
            None => {}
        }
    }

    /// Counts how many times each answer index was selected across all players.
    ///
    /// Unlike `answer_counts()` which groups by exact `Vec<usize>`, this counts
    /// per-index selections for results display.
    fn per_index_answer_counts(&self) -> FxHashMap<usize, usize> {
        let mut counts = FxHashMap::default();
        for (indices, _) in self.user_answers.values() {
            for &i in indices {
                *counts.entry(i).or_default() += 1;
            }
        }
        counts
    }

    /// Starts the multiple-choice slide by entering [`Phase::Question`].
    pub fn play<F: TunnelFinder, S: ScheduleMessageFn>(
        &mut self,
        team_manager: Option<&TeamManager<crate::options::NameStyle>>,
        watchers: &Watchers,
        schedule_message: S,
        tick: impl Tick,
        tunnel_finder: F,
        index: usize,
        count: usize,
    ) {
        self.enter_phase(
            Phase::Unstarted,
            team_manager,
            watchers,
            schedule_message,
            tick,
            tunnel_finder,
            index,
            count,
        );
    }

    /// Determines which answer options should be visible to a specific participant
    ///
    /// In individual games, players see all answer options. In team games, answer
    /// options are distributed among team members to encourage collaboration.
    /// Hosts see all options in individual mode but none in team mode.
    ///
    /// # Arguments
    ///
    /// * `_id` - The participant's ID (currently unused)
    /// * `watcher_kind` - The type of participant (host, player, unassigned)
    /// * `team_size` - Number of active members in the participant's team
    /// * `team_index` - The participant's index within their team
    /// * `is_team` - Whether this is a team-based game
    ///
    /// # Returns
    ///
    /// A vector of answer options, some potentially hidden based on game mode and participant role
    fn get_answers_for_player(
        &self,
        _id: Id,
        watcher_kind: ValueKind,
        team_size: usize,
        team_index: usize,
        is_team: bool,
    ) -> Vec<PossiblyHidden<fuiz_protocol::TextOrMedia<&str>>> {
        match watcher_kind {
            ValueKind::Host | ValueKind::Unassigned => {
                if is_team {
                    std::iter::repeat_n(PossiblyHidden::Hidden, self.config.answers.len()).collect_vec()
                } else {
                    self.config
                        .answers
                        .iter()
                        .map(|answer_choice| PossiblyHidden::Visible(answer_choice.content.to_message()))
                        .collect_vec()
                }
            }
            ValueKind::Player => match self.config.answers.len() {
                0 => Vec::new(),
                answer_count => {
                    let adjusted_team_index = (team_index % team_size) % answer_count;

                    self.config
                        .answers
                        .iter()
                        .enumerate()
                        .map(|(answer_index, answer_choice)| {
                            if answer_index % team_size == adjusted_team_index {
                                PossiblyHidden::Visible(answer_choice.content.to_message())
                            } else {
                                PossiblyHidden::Hidden
                            }
                        })
                        .collect_vec()
                }
            },
        }
    }

    /// Generates a synchronization message for a participant joining during the question
    ///
    /// This method creates the appropriate sync message based on the current slide state,
    /// allowing newly connected participants to see the current question state with
    /// correct timing and answer visibility.
    ///
    /// # Arguments
    ///
    /// * `watcher_id` - ID of the participant to synchronize
    /// * `watcher_kind` - Type of participant (host, player, unassigned)
    /// * `team_manager` - Optional team manager for team-based games
    /// * `tunnel_finder` - Function to find communication tunnels for participants
    /// * `index` - Current slide index in the game
    /// * `count` - Total number of slides in the game
    ///
    /// # Returns
    ///
    /// A `SyncMessage` appropriate for the current state and participant type
    ///
    /// # Type Parameters
    ///
    /// * `T` - Type implementing the Tunnel trait for participant communication
    /// * `F` - Function type for finding tunnels by participant ID
    pub fn state_message<F: TunnelFinder>(
        &self,
        now: Timestamp,
        watcher_id: Id,
        watcher_kind: ValueKind,
        team_manager: Option<&TeamManager<crate::options::NameStyle>>,
        tunnel_finder: F,
        index: usize,
        count: usize,
    ) -> SyncMessage<'_> {
        match self.state() {
            Phase::Unstarted => SyncMessage::SlideAnnouncement {
                index,
                count,
                points_awarded: self.config.points_awarded,
                duration: self
                    .config
                    .introduce_slide
                    .map(|duration| duration.saturating_sub(self.elapsed(now))),
                answer_mode: self.config.answer_mode,
            },
            Phase::Question => SyncMessage::QuestionAnnouncement(Question {
                index,
                count,
                question: &self.config.title,
                media: self.config.media.as_ref().map(Media::to_message),
                duration: self
                    .config
                    .introduce_question
                    .map(|duration| duration.saturating_sub(self.elapsed(now))),
            }),
            Phase::Answers => SyncMessage::AnswersAnnouncement {
                index,
                count,
                question: &self.config.title,
                media: self.config.media.as_ref().map(Media::to_message),
                duration: self
                    .config
                    .time_limit
                    .map(|duration| duration.saturating_sub(self.elapsed(now))),
                answers: self.get_answers_for_player(
                    watcher_id,
                    watcher_kind,
                    team_manager.map_or(1, |tm| tm.alive_team_size(watcher_id, &tunnel_finder)),
                    team_manager.map_or(0, |tm| tm.alive_team_index(watcher_id, &tunnel_finder)),
                    team_manager.is_some(),
                ),
                answered_count: get_answered_count(self),
                answer_mode: self.config.answer_mode,
            },
            Phase::AnswersResults => {
                let answer_count = self.per_index_answer_counts();

                SyncMessage::AnswersResults {
                    index,
                    count,
                    question: &self.config.title,
                    media: self.config.media.as_ref().map(Media::to_message),
                    answers: self.config.answers.iter().map(|a| a.content.to_message()).collect_vec(),
                    results: self
                        .config
                        .answers
                        .iter()
                        .enumerate()
                        .map(|(i, a)| AnswerChoiceResult {
                            correct: a.correct,
                            count: *answer_count.get(&i).unwrap_or(&0),
                        })
                        .collect_vec(),
                    answer_mode: self.config.answer_mode,
                    explanation: self.config.explanation.as_deref(),
                }
            }
        }
    }

    /// Handles scheduled alarm messages for timed state transitions
    ///
    /// This method processes alarm messages that trigger automatic transitions
    /// between slide states at predetermined times, such as moving from question
    /// display to answer selection or from answers to results.
    ///
    /// # Arguments
    ///
    /// * `watchers` - Connection manager for all participants
    /// * `team_manager` - Optional team manager for team-based games
    /// * `schedule_message` - Function to schedule delayed messages for timing
    /// * `tunnel_finder` - Function to find communication tunnels for participants
    /// * `message` - The alarm message to process
    /// * `index` - Current slide index in the game
    ///
    /// # Returns
    ///
    /// A `SlideAction` indicating whether to stay on the current slide or advance
    ///
    /// # Type Parameters
    ///
    /// * `T` - Type implementing the Tunnel trait for participant communication
    /// * `F` - Function type for finding tunnels by participant ID
    /// * `S` - Function type for scheduling alarm messages
    pub(crate) fn receive_alarm<F: TunnelFinder, S: ScheduleMessageFn>(
        &mut self,
        watchers: &Watchers,
        team_manager: Option<&TeamManager<crate::options::NameStyle>>,
        schedule_message: S,
        tick: impl Tick,
        tunnel_finder: F,
        message: &crate::AlarmMessage,
        index: usize,
        count: usize,
    ) -> SlideAction<S> {
        if let crate::AlarmMessage::MultipleChoice(inner) = message {
            self.default_receive_alarm(
                inner.to,
                team_manager,
                watchers,
                schedule_message,
                tick,
                tunnel_finder,
                index,
                count,
            )
        } else {
            SlideAction::Stay
        }
    }
}

impl QuestionReceiveMessage for State {
    fn receive_host_next<F: TunnelFinder, S: ScheduleMessageFn>(
        &mut self,
        leaderboard: &mut Leaderboard,
        watchers: &Watchers,
        team_manager: Option<&TeamManager<crate::options::NameStyle>>,
        schedule_message: S,
        tick: impl Tick,
        tunnel_finder: F,
        index: usize,
        count: usize,
    ) -> SlideAction<S> {
        self.default_receive_host_next(
            leaderboard,
            watchers,
            team_manager,
            schedule_message,
            tick,
            tunnel_finder,
            index,
            count,
        )
    }

    fn receive_player_message<F: TunnelFinder>(
        &mut self,
        watcher_id: Id,
        message: IncomingPlayerMessage,
        watchers: &Watchers,
        tick: impl Tick,
        tunnel_finder: F,
    ) {
        if self.state() != Phase::Answers {
            return;
        }
        let answer = match self.config.answer_mode {
            AnswerMode::SingleAnswer => {
                if let IncomingPlayerMessage::IndexAnswer(selected_answer_index) = message
                    && selected_answer_index < self.config.answers.len()
                {
                    Some(vec![selected_answer_index])
                } else {
                    None
                }
            }
            AnswerMode::MultipleAnswers => {
                if let IncomingPlayerMessage::IndexArrayAnswer(selected_answer_indices) = message
                    && !selected_answer_indices.is_empty()
                    && selected_answer_indices.iter().all(|&i| i < self.config.answers.len())
                    && selected_answer_indices
                        .iter()
                        .collect::<std::collections::HashSet<_>>()
                        .len()
                        == selected_answer_indices.len()
                {
                    // In the order shown, whichever was tapped first.
                    Some(selected_answer_indices.into_iter().sorted_unstable().collect_vec())
                } else {
                    None
                }
            }
        };

        if let Some(answer) = answer {
            self.record_answer_at(watcher_id, answer, tick.now());
            self.handle_post_answer(watchers, &tunnel_finder);
        }
    }
}
