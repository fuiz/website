//! Pin (drop a marker on an image) question implementation
//!
//! Players tap a point on the slide's image. Two flavours share this module
//! because the mechanic is identical and only the scoring differs:
//!
//! - **Pin answer**: `correct_area` is set, and a pin inside it earns points.
//! - **Drop pin**: `correct_area` is absent, so the slide simply collects
//!   opinions and the room sees where everyone pinned.
//!
//! Coordinates are normalised to `0.0..=1.0` of the image's width and height,
//! so they survive any rendering size. Values arriving outside that box are
//! clamped rather than rejected; a pin dropped a pixel off the edge is still
//! a pin.

pub use fuiz_protocol::slides::pin::{Phase, Point, Results, Shape};
use fuiz_protocol::slides::{Question, pin as protocol};
use fuiz_quiz::Media;
pub use fuiz_quiz::pin::SlideConfig;
use fuiz_quiz::pin::{is_right, on_picture};
use std::time::Duration;

use itertools::Itertools;
use rustc_hash::FxHashMap;
#[cfg(feature = "serializable")]
use serde::{Deserialize, Serialize};

use crate::tick::Tick;
use crate::time::Timestamp;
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

/// Runtime state for a pin slide
#[derive(Debug, Clone)]
#[cfg_attr(feature = "serializable", derive(Serialize, Deserialize))]
pub struct State {
    /// The configuration this state was created from
    config: SlideConfig,

    // Runtime State
    /// Player pins (already clamped into the image) with submission timestamps
    user_answers: FxHashMap<Id, (Point, Timestamp)>,
    /// Shared runtime core: slide phase, answer-start timestamp, live-answered tally.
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

/// Scheduled phase-transition alarm for pin slides.
pub type AlarmMessage = ProceedFromSlideIntoSlide<Phase>;

impl_slide_core!(State, Phase);

impl AnswerHandler<Point> for State {
    fn user_answers(&self) -> &FxHashMap<Id, (Point, Timestamp)> {
        &self.user_answers
    }

    fn user_answers_mut(&mut self) -> &mut FxHashMap<Id, (Point, Timestamp)> {
        &mut self.user_answers
    }

    fn transform_answer(&self, answer: Point) -> Point {
        on_picture(answer)
    }

    fn is_correct_answer(&self, answer: &Point) -> bool {
        self.config
            .correct_area
            .as_ref()
            .is_some_and(|area| is_right(*answer, area))
    }

    fn recap_answer(&self, _answer: &Point) -> Option<String> {
        // Coordinates mean nothing without the picture under them.
        None
    }

    fn describe_answer(&self, answer: &Point) -> String {
        // A coordinate pair is the only honest way to name a spot on a picture.
        format!("{:.0}%, {:.0}%", answer.x * 100.0, answer.y * 100.0)
    }

    fn question_text(&self) -> &str {
        &self.config.title
    }

    fn is_graded(&self) -> bool {
        // A target makes a pin question; without one it is a drop pin, an opinion.
        self.config.correct_area.is_some()
    }

    fn explanation(&self) -> Option<&str> {
        self.config.explanation.as_deref()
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
            let results = self.results();
            watchers.announce_with(
                |_, kind| {
                    // Someone still typing their name would lose that screen.
                    (kind != ValueKind::Unassigned).then(|| {
                        UpdateMessage::AnswersResults {
                            correct_area: self.config.correct_area.clone(),
                            results: matches!(kind, ValueKind::Host).then(|| results.clone()),
                            explanation: self.config.explanation.as_deref(),
                        }
                        .into()
                    })
                },
                tunnel_finder,
            );
        }
    }
}

impl PhasedSlide<Point> for State {
    fn enter_phase<F: TunnelFinder, S: ScheduleMessageFn>(
        &mut self,
        phase: Phase,
        _team_manager: Option<&TeamManager<crate::options::NameStyle>>,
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

                // Announced before any skip ahead. This is the only live
                // message carrying the question and its media, and the one
                // that opens the input carries neither, so a zero-length
                // intro must not be allowed to swallow it.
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
                self.start_timer_at(tick.now());
                self.reserve_for_players(watchers.specific_count(ValueKind::Player));

                watchers.announce(
                    &UpdateMessage::AnswersAnnouncement {
                        duration: self.config.time_limit,
                        scored: self.config.correct_area.is_some(),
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
    /// Announces the upcoming question's type and scoring (the `Unstarted`
    /// phase), then auto-advances after `introduce_slide`.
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
                scored: self.config.correct_area.is_some(),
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

    /// Collects every pin. Sent to the host alone, so the room does not each
    /// carry a copy of a payload only the host's map draws.
    fn results(&self) -> Results {
        Results {
            pins: self.user_answers.values().map(|(point, _)| *point).collect_vec(),
            correct_count: self.config.correct_area.as_ref().map(|_| self.correct_count()),
            total_count: self.user_answers.len(),
        }
    }

    /// Starts the pin slide by entering the [`Phase::Unstarted`] phase.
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

    /// Synchronization message for a newly connected watcher.
    pub fn state_message(
        &self,
        now: Timestamp,
        watcher_kind: ValueKind,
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
                scored: self.config.correct_area.is_some(),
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
                scored: self.config.correct_area.is_some(),
                answered_count: get_answered_count(self),
            },
            Phase::AnswersResults => SyncMessage::AnswersResults {
                index,
                count,
                question: &self.config.title,
                media: self.config.media.as_ref().map(Media::to_message),
                correct_area: self.config.correct_area.clone(),
                results: matches!(watcher_kind, ValueKind::Host).then(|| self.results()),
                explanation: self.config.explanation.as_deref(),
            },
        }
    }

    /// Forwards a phase-transition alarm to [`PhasedSlide::default_receive_alarm`].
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
        if let crate::AlarmMessage::Pin(inner) = message {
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
        if let IncomingPlayerMessage::PointAnswer { x, y } = message {
            self.record_answer_at(watcher_id, Point { x, y }, tick.now());
            self.handle_post_answer(watchers, &tunnel_finder);
        }
    }
}

#[cfg(test)]
#[cfg_attr(coverage_nightly, coverage(off))]
mod tests {
    use super::*;

    /// Pin coordinates ride through float arithmetic, so compare them by
    /// closeness rather than by bit pattern.
    #[track_caller]
    fn assert_coord(actual: f64, expected: f64) {
        assert!((actual - expected).abs() < 1e-9, "expected {expected}, got {actual}");
    }

    fn ellipse(x: f64, y: f64, rx: f64, ry: f64) -> Shape {
        Shape::Ellipse {
            center: Point { x, y },
            radius_x: rx,
            radius_y: ry,
        }
    }

    #[test]
    fn the_recap_does_not_quote_coordinates() {
        let state = config(Some(ellipse(0.5, 0.5, 0.1, 0.1))).to_state();
        assert_eq!(state.recap_answer(&Point { x: 0.61, y: 0.38 }), None);
    }

    fn config(correct_area: Option<Shape>) -> SlideConfig {
        SlideConfig {
            title: "Where is Rome?".to_string(),
            media: None,
            explanation: None,
            introduce_slide: None,
            introduce_question: None,
            time_limit: None,
            points_awarded: if correct_area.is_some() { 1000 } else { 0 },
            correct_area,
        }
    }

    #[test]
    fn pins_are_clamped_into_the_image() {
        let mut state = config(None).to_state();
        let id = Id::new();
        state.record_answer(id, Point { x: -0.5, y: 2.0 });
        let stored = state.user_answers().get(&id).map(|(p, _)| *p).expect("recorded");
        assert_coord(stored.x, 0.0);
        assert_coord(stored.y, 1.0);
    }

    #[test]
    fn nan_falls_back_to_the_centre_while_infinity_clamps() {
        let mut state = config(None).to_state();
        let id = Id::new();
        state.record_answer(
            id,
            Point {
                x: f64::NAN,
                y: f64::INFINITY,
            },
        );
        let stored = state.user_answers().get(&id).map(|(p, _)| *p).expect("recorded");
        assert_coord(stored.x, 0.5);
        assert_coord(stored.y, 1.0);
    }

    #[test]
    fn drop_pins_never_score() {
        let state = config(None).to_state();
        assert!(!state.is_correct_answer(&Point { x: 0.5, y: 0.5 }));
        assert!(state.results().correct_count.is_none());
    }

    #[test]
    fn results_count_hits_against_the_target() {
        let mut state = config(Some(ellipse(0.5, 0.5, 0.1, 0.1))).to_state();
        state.record_answer(Id::new(), Point { x: 0.5, y: 0.5 });
        state.record_answer(Id::new(), Point { x: 0.52, y: 0.5 });
        state.record_answer(Id::new(), Point { x: 0.9, y: 0.9 });

        let results = state.results();
        assert_eq!(results.total_count, 3);
        assert_eq!(results.correct_count, Some(2));
        assert_eq!(results.pins.len(), 3);
    }
}
