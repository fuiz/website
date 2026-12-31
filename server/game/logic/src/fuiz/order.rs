//! Order/ranking question implementation
//!
//! This module implements the order question type for Fuiz games.
//! Order questions present a set of items that players must arrange
//! in a specific sequence. Players drag and drop or reorder items
//! to match the correct ordering, and scoring is based on how close
//! their arrangement is to the correct order.

pub use fuiz_protocol::slides::order::Phase;
use fuiz_protocol::slides::{Question, order as protocol};
use std::time::Duration;

use crate::tick::{Rng, Tick};
use crate::time::Timestamp;
use garde::Validate;
use itertools::Itertools;
use rustc_hash::FxHashMap;
use serde::Serialize;
use serde_with::DurationMilliSeconds;

use crate::{
    fuiz::config::{ScheduleMessageFn, SlideAction},
    leaderboard::Leaderboard,
    session::TunnelFinder,
    teams::TeamManager,
    watcher::{Id, ValueKind, Watchers},
};

use super::{
    super::game::IncomingPlayerMessage,
    common::{
        ANSWER_GRACE, AnswerHandler, PhasedSlide, ProceedFromSlideIntoSlide, QuestionReceiveMessage, SlideCore,
        SlideStateManager, SlideTimer, get_answered_count, impl_slide_core,
    },
    media::Media,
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

/// Labels for the ordering axis in an order question
///
/// These labels help players understand what the ordering represents,
/// such as "Earliest" to "Latest" or "Smallest" to "Largest".
#[derive(Debug, Clone, Default, Serialize, serde::Deserialize, Validate)]
#[garde(context(crate::settings::Settings as ctx))]
pub struct AxisLabels {
    /// Label for the start/left end of the ordering axis
    #[garde(length(chars, max = ctx.order.max_label_length))]
    from: Option<String>,
    /// Label for the end/right end of the ordering axis
    #[garde(length(chars, max = ctx.order.max_label_length))]
    to: Option<String>,
}

impl<'a> From<&'a AxisLabels> for protocol::AxisLabels<&'a str> {
    fn from(AxisLabels { from, to }: &'a AxisLabels) -> Self {
        Self {
            from: from.as_deref(),
            to: to.as_deref(),
        }
    }
}

/// Configuration for an order question slide
///
/// Contains all the settings and content for a single order question,
/// including the question text, media, timing, items to be ordered,
/// and axis labels for the ordering interface.
#[derive(Debug, Clone, Serialize, serde::Deserialize, Validate)]
#[garde(context(crate::settings::Settings as ctx))]
pub struct SlideConfig {
    /// The question title, represents what's being asked
    #[garde(length(chars, min = ctx.question.min_title_length, max = ctx.question.max_title_length))]
    title: String,
    /// Accompanying media
    #[garde(dive)]
    media: Option<Media>,
    /// Why the right answer is right, shown with the results. It is only ever
    /// sent along with them, so a player can't read it early.
    #[garde(length(chars, max = ctx.question.max_explanation_length))]
    #[serde(default)]
    explanation: Option<String>,
    /// Duration of the slide-announcement intro shown before the question: an
    /// animation naming the question type and its scoring. Absent means a
    /// default duration; `null` is host-paced (skip manually); a value auto-advances
    /// after it. The host can always skip early.
    #[garde(custom(|val, ctx: &crate::settings::Settings| ctx.question.validate_introduce_slide(val)))]
    #[serde(
        default = "crate::fuiz::common::default_introduce_slide",
        with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>"
    )]
    introduce_slide: Option<Duration>,
    /// Time before the question is displayed.
    /// `None` means host-paced: the host must manually advance.
    #[garde(custom(|val, ctx: &crate::settings::Settings| ctx.question.validate_introduce_question(val)))]
    #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
    introduce_question: Option<Duration>,
    /// Time where players can answer the question.
    /// `None` means host-paced: no timer, host advances manually.
    #[garde(custom(|val, ctx: &crate::settings::Settings| ctx.question.validate_time_limit(val)))]
    #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
    time_limit: Option<Duration>,
    /// Maximum number of points awarded the question, decreases linearly to half the amount by the end of the slide
    #[garde(skip)]
    points_awarded: u64,
    /// Accompanying answers in the correct order
    #[garde(length(max = ctx.order.max_answer_count),
        inner(length(chars, max = ctx.answer_text.max_length))
    )]
    answers: Vec<String>,
    /// From and to labels for the order
    #[garde(dive)]
    axis_labels: AxisLabels,
}

/// Runtime state for an order question during gameplay
///
/// This struct maintains the dynamic state of an order question as it
/// progresses through its phases, tracking player arrangements, timing
/// information, shuffled item order, and current presentation state.
#[derive(Debug, Clone)]
#[cfg_attr(feature = "serializable", derive(Serialize, serde::Deserialize))]
pub struct State {
    /// The configuration this state was created from
    config: SlideConfig,

    // Runtime State
    /// Items in shuffled order as presented to players
    shuffled_answers: Vec<String>,
    /// Player arrangements with submission timestamps
    user_answers: FxHashMap<Id, (Vec<String>, Timestamp)>,
    /// Shared runtime core: slide phase, answer-start timestamp, live-answered tally.
    #[cfg_attr(feature = "serializable", serde(flatten))]
    core: SlideCore<Phase>,
}

impl SlideConfig {
    /// Creates a new runtime state from this configuration
    ///
    /// This method initializes a fresh state for gameplay, setting up
    /// empty answer tracking, unshuffled items, and the initial unstarted phase.
    ///
    /// # Returns
    ///
    /// A new `State` ready for gameplay
    pub fn to_state(&self) -> State {
        State {
            config: self.clone(),
            shuffled_answers: Vec::new(),
            user_answers: FxHashMap::default(),
            core: SlideCore::default(),
        }
    }
}

/// What is new, for those who follow the slide.
pub type UpdateMessage<'a> = protocol::UpdateMessage<&'a str>;

/// All there is to the slide, for those who have just connected.
pub type SyncMessage<'a> = protocol::SyncMessage<&'a str>;

/// Scheduled phase-transition alarm for order slides.
pub type AlarmMessage = ProceedFromSlideIntoSlide<Phase>;

/// Items as they are in messages.
fn texts(items: &[String]) -> Vec<&str> {
    items.iter().map(String::as_str).collect()
}

impl_slide_core!(State, Phase);

impl AnswerHandler<Vec<String>> for State {
    fn user_answers(&self) -> &FxHashMap<Id, (Vec<String>, Timestamp)> {
        &self.user_answers
    }

    fn user_answers_mut(&mut self) -> &mut FxHashMap<Id, (Vec<String>, Timestamp)> {
        &mut self.user_answers
    }

    fn is_correct_answer(&self, answer: &Vec<String>) -> bool {
        answer == &self.config.answers
    }

    fn describe_answer(&self, answer: &Vec<String>) -> String {
        answer.join(" → ")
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
        Some(self.describe_answer(&self.config.answers))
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
            let correct_count = self.correct_count();
            watchers.announce(
                &UpdateMessage::AnswersResults {
                    answers: texts(&self.config.answers),
                    results: (correct_count, self.user_answers.len() - correct_count),
                    explanation: self.config.explanation.as_deref(),
                }
                .into(),
                tunnel_finder,
            );
        }
    }
}

impl PhasedSlide<Vec<String>> for State {
    fn enter_phase<F: TunnelFinder, S: ScheduleMessageFn>(
        &mut self,
        phase: Phase,
        _team_manager: Option<&TeamManager<crate::names::NameStyle>>,
        watchers: &Watchers,
        schedule_message: S,
        tick: impl Tick,
        tunnel_finder: F,
        index: usize,
        count: usize,
    ) {
        match phase {
            Phase::Unstarted => {
                self.announce_slide(watchers, schedule_message, tick, tunnel_finder, index, count);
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
                        media: self.config.media.as_ref().map(Into::into),
                        duration: self.config.introduce_question,
                    })
                    .into(),
                    &tunnel_finder,
                );
                if let Some(duration) = self.config.introduce_question {
                    if duration.is_zero() {
                        self.enter_phase(
                            Phase::Answers,
                            None,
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
                self.shuffled_answers.clone_from(&self.config.answers);
                // Drawn from the tick so a replay deals the same order players saw.
                tick.rng().shuffle(&mut self.shuffled_answers);
                // Three or more dealt in the right order would leave nothing to
                // do. Two are left to chance, or the answer would be to swap.
                if self.shuffled_answers.len() > 2 && self.shuffled_answers == self.config.answers {
                    self.shuffled_answers.rotate_left(1);
                }

                self.start_timer_at(tick.now());
                self.reserve_for_players(watchers.specific_count(ValueKind::Player));

                watchers.announce(
                    &UpdateMessage::AnswersAnnouncement {
                        axis_labels: (&self.config.axis_labels).into(),
                        answers: texts(&self.shuffled_answers),
                        duration: self.config.time_limit,
                    }
                    .into(),
                    tunnel_finder,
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
    /// Whether `answer` is every item once, in some order. Anything else didn't
    /// come from the game's own screen, and could be of any size.
    fn is_arrangement(&self, answer: &[String]) -> bool {
        answer.len() == self.config.answers.len() && answer.iter().sorted().eq(self.config.answers.iter().sorted())
    }

    /// Announces the upcoming question's type and scoring (the `Unstarted`
    /// phase), then auto-advances to the question after `introduce_slide`:
    /// immediately if zero, never if `None` (host-paced).
    fn announce_slide<F: TunnelFinder, S: ScheduleMessageFn>(
        &mut self,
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
            }
            .into(),
            &tunnel_finder,
        );
        match self.config.introduce_slide {
            Some(duration) if duration.is_zero() => self.enter_phase(
                Phase::Question,
                None,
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

    /// Starts the order slide by sending initial question announcements
    ///
    /// This method initiates the question flow by transitioning to the question phase
    /// and announcing the question to all participants. It schedules the transition
    /// to the ordering phase based on the configured introduction duration.
    ///
    /// # Arguments
    ///
    /// * `watchers` - Connection manager for all participants
    /// * `schedule_message` - Function to schedule delayed messages for timing
    /// * `tunnel_finder` - Function to find communication tunnels for participants
    /// * `index` - Current slide index in the game
    /// * `count` - Total number of slides in the game
    ///
    /// # Type Parameters
    ///
    /// * `T` - Type implementing the Tunnel trait for participant communication
    /// * `F` - Function type for finding tunnels by participant ID
    /// * `S` - Function type for scheduling alarm messages
    pub fn play<F: TunnelFinder, S: ScheduleMessageFn>(
        &mut self,
        watchers: &Watchers,
        schedule_message: S,
        tick: impl Tick,
        tunnel_finder: F,
        index: usize,
        count: usize,
    ) {
        self.enter_phase(
            Phase::Unstarted,
            None,
            watchers,
            schedule_message,
            tick,
            tunnel_finder,
            index,
            count,
        );
    }

    /// Generates a synchronization message for a participant joining during the question
    ///
    /// This method creates the appropriate sync message based on the current slide state,
    /// allowing newly connected participants to see the current question state with
    /// correct timing and item arrangement.
    ///
    /// # Arguments
    ///
    /// * `index` - Current slide index in the game
    /// * `count` - Total number of slides in the game
    ///
    /// # Returns
    ///
    /// A `SyncMessage` appropriate for the current state
    pub fn state_message(&self, now: Timestamp, index: usize, count: usize) -> SyncMessage<'_> {
        match self.state() {
            Phase::Unstarted => SyncMessage::SlideAnnouncement {
                index,
                count,
                points_awarded: self.config.points_awarded,
                duration: self
                    .config
                    .introduce_slide
                    .map(|duration| duration.saturating_sub(self.elapsed(now))),
            },
            Phase::Question => SyncMessage::QuestionAnnouncement(Question {
                index,
                count,
                question: &self.config.title,
                media: self.config.media.as_ref().map(Into::into),
                duration: self
                    .config
                    .introduce_question
                    .map(|duration| duration.saturating_sub(self.elapsed(now))),
            }),
            Phase::Answers => SyncMessage::AnswersAnnouncement {
                index,
                count,
                question: &self.config.title,
                axis_labels: (&self.config.axis_labels).into(),
                media: self.config.media.as_ref().map(Into::into),
                answers: texts(&self.shuffled_answers),
                duration: self
                    .config
                    .time_limit
                    .map(|duration| duration.saturating_sub(self.elapsed(now))),
                answered_count: get_answered_count(self),
            },
            Phase::AnswersResults => SyncMessage::AnswersResults {
                index,
                count,
                question: &self.config.title,
                axis_labels: (&self.config.axis_labels).into(),
                media: self.config.media.as_ref().map(Into::into),
                answers: texts(&self.config.answers),
                shown: texts(&self.shuffled_answers),
                results: {
                    let correct_count = self.correct_count();
                    (correct_count, self.user_answers.len() - correct_count)
                },
                explanation: self.config.explanation.as_deref(),
            },
        }
    }

    /// Handles scheduled alarm messages for timed state transitions
    ///
    /// This method processes alarm messages that trigger automatic transitions
    /// between slide states at predetermined times, such as moving from question
    /// display to item ordering or from ordering to results.
    ///
    /// # Arguments
    ///
    /// * `_leaderboard` - Mutable reference to the game leaderboard (unused)
    /// * `watchers` - Connection manager for all participants
    /// * `_team_manager` - Optional team manager for team-based games (unused)
    /// * `schedule_message` - Function to schedule delayed messages for timing
    /// * `tunnel_finder` - Function to find communication tunnels for participants
    /// * `message` - The alarm message to process
    /// * `index` - Current slide index in the game
    /// * `count` - Total number of slides in the game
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
        schedule_message: S,
        tick: impl Tick,
        tunnel_finder: F,
        message: &crate::AlarmMessage,
        index: usize,
        count: usize,
    ) -> SlideAction<S> {
        if let crate::AlarmMessage::Order(inner) = message {
            self.default_receive_alarm(
                inner.to,
                None,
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
        team_manager: Option<&TeamManager<crate::names::NameStyle>>,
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
        if let IncomingPlayerMessage::StringArrayAnswer(v) = message
            && self.is_arrangement(&v)
        {
            self.record_answer_at(watcher_id, v, tick.now());
            self.handle_post_answer(watchers, &tunnel_finder);
        }
    }
}
