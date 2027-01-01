//! Slider (numeric estimate) question implementation
//!
//! Players drag a slider along a numeric range and submit a value. The answer
//! is correct when it lands within `tolerance` of the configured value, so the
//! type works both for exact-value questions (`tolerance: 0`) and for
//! "how close can you get" estimates.
//!
//! Submitted values are snapped to the configured `step` grid and clamped to
//! `[min, max]` server-side, so the results histogram always has one bucket per
//! reachable value regardless of what a client sends.

pub use fuiz_protocol::slides::slider::{Phase, Range, Results, ValueCount};
use fuiz_protocol::slides::{Question, slider as protocol};
use fuiz_quiz::Media;
pub use fuiz_quiz::slider::SlideConfig;
use fuiz_quiz::slider::{is_right, snap};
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

/// Runtime state for a slider slide
#[derive(Debug, Clone)]
#[cfg_attr(feature = "serializable", derive(Serialize, Deserialize))]
pub struct State {
    /// The configuration this state was created from
    config: SlideConfig,

    // Runtime State
    /// Player values (already snapped to the step grid) with submission timestamps
    user_answers: FxHashMap<Id, (f64, Timestamp)>,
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

/// Scheduled phase-transition alarm for slider slides.
pub type AlarmMessage = ProceedFromSlideIntoSlide<Phase>;

impl_slide_core!(State, Phase);

impl AnswerHandler<f64> for State {
    fn user_answers(&self) -> &FxHashMap<Id, (f64, Timestamp)> {
        &self.user_answers
    }

    fn user_answers_mut(&mut self) -> &mut FxHashMap<Id, (f64, Timestamp)> {
        &mut self.user_answers
    }

    fn transform_answer(&self, answer: f64) -> f64 {
        snap(answer, &self.config.range)
    }

    fn is_correct_answer(&self, answer: &f64) -> bool {
        is_right(*answer, self.config.correct, self.config.tolerance, &self.config.range)
    }

    fn describe_answer(&self, answer: &f64) -> String {
        self.config.describe(*answer)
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
        Some(self.config.describe_right())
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
            watchers.announce(
                &UpdateMessage::AnswersResults {
                    range: self.config.range,
                    unit: self.config.unit.as_deref(),
                    correct: self.config.correct,
                    tolerance: self.config.tolerance,
                    results: self.results(),
                    explanation: self.config.explanation.as_deref(),
                }
                .into(),
                tunnel_finder,
            );
        }
    }
}

impl PhasedSlide<f64> for State {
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
                        range: self.config.range,
                        unit: self.config.unit.as_deref(),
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
    /// phase), then auto-advances after `introduce_slide`: immediately if
    /// zero, never if `None` (host-paced).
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

    /// Groups the submitted values into an ascending histogram.
    ///
    /// Answers are snapped on the way in, so grouping by step index is exact
    /// rather than a float-equality gamble.
    fn results(&self) -> Results {
        let step = self.config.range.step;
        let min = self.config.range.min;

        let mut per_step: FxHashMap<i64, usize> = FxHashMap::default();
        let mut sum = 0.0;
        let mut correct_count = 0;
        for (value, _) in self.user_answers.values() {
            let bucket = ((value - min) / step).round() as i64;
            *per_step.entry(bucket).or_default() += 1;
            sum += value;
            if self.is_correct_answer(value) {
                correct_count += 1;
            }
        }

        let total_count = self.user_answers.len();

        Results {
            distribution: per_step
                .into_iter()
                .sorted_by_key(|(bucket, _)| *bucket)
                .map(|(bucket, count)| ValueCount {
                    value: snap(min + bucket as f64 * step, &self.config.range),
                    count,
                })
                .collect_vec(),
            average: (total_count > 0).then_some(sum / total_count as f64),
            correct_count,
            total_count,
        }
    }

    /// Starts the slider slide by entering the [`Phase::Unstarted`] phase.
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

    /// Synchronization message for a newly connected watcher, derived from the
    /// current phase.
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
                range: self.config.range,
                unit: self.config.unit.as_deref(),
                answered_count: get_answered_count(self),
            },
            Phase::AnswersResults => SyncMessage::AnswersResults {
                index,
                count,
                question: &self.config.title,
                media: self.config.media.as_ref().map(Media::to_message),
                range: self.config.range,
                unit: self.config.unit.as_deref(),
                correct: self.config.correct,
                tolerance: self.config.tolerance,
                results: self.results(),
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
        if let crate::AlarmMessage::Slider(inner) = message {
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
        if let IncomingPlayerMessage::NumberAnswer(value) = message
            && value.is_finite()
        {
            self.record_answer_at(watcher_id, value, tick.now());
            self.handle_post_answer(watchers, &tunnel_finder);
        }
    }
}

#[cfg(test)]
#[cfg_attr(coverage_nightly, coverage(off))]
mod tests {
    use super::*;

    /// Slider values ride through float arithmetic, so compare them by
    /// closeness rather than by bit pattern.
    #[track_caller]
    fn assert_value(actual: f64, expected: f64) {
        assert!((actual - expected).abs() < 1e-9, "expected {expected}, got {actual}");
    }

    fn config(range: Range, correct: f64, tolerance: f64) -> SlideConfig {
        SlideConfig {
            title: "How tall?".to_string(),
            media: None,
            explanation: None,
            introduce_slide: None,
            introduce_question: None,
            time_limit: None,
            points_awarded: 1000,
            range,
            correct,
            tolerance,
            unit: None,
        }
    }

    #[test]
    fn results_bucket_by_value_and_average() {
        let mut state = config(Range::default(), 50.0, 0.0).to_state();
        state.record_answer(Id::new(), 10.0);
        state.record_answer(Id::new(), 10.0);
        state.record_answer(Id::new(), 50.0);

        let results = state.results();
        assert_eq!(results.total_count, 3);
        assert_eq!(results.correct_count, 1);
        assert_eq!(
            results.distribution.iter().map(|v| v.count).collect::<Vec<_>>(),
            vec![2, 1]
        );
        assert_value(results.distribution[0].value, 10.0);
        assert_value(results.distribution[1].value, 50.0);
        assert!((results.average.expect("answers exist") - 70.0 / 3.0).abs() < 1e-9);
    }

    #[test]
    fn results_are_empty_without_answers() {
        let state = config(Range::default(), 50.0, 0.0).to_state();
        let results = state.results();
        assert_eq!(results.total_count, 0);
        assert_eq!(results.distribution, []);
        assert!(results.average.is_none());
    }

    #[test]
    fn recorded_answers_are_snapped() {
        let mut state = config(
            Range {
                min: 0.0,
                max: 10.0,
                step: 5.0,
            },
            5.0,
            0.0,
        )
        .to_state();
        let id = Id::new();
        state.record_answer(id, 7.4);
        assert_value(state.user_answers().get(&id).map(|(v, _)| *v).expect("recorded"), 5.0);
    }
}
