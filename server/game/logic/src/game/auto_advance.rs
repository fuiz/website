//! Moving on without the host: the countdown on screens that wait for them

use std::time::Duration;

use fuiz_protocol::{
    HostScreen,
    game::{AutoAdvanceStatus, NextAdvance},
};
use serde::{Deserialize, Serialize};

use super::{Game, State, UpdateMessage};
use crate::{
    AlarmMessage,
    session::TunnelFinder,
    slides::state::{ScheduleMessageFn, SlideState},
    tick::Tick,
    watcher::ValueKind,
};

/// An auto-advance counting down on the host's screen.
#[derive(Debug, Clone, Copy)]
#[cfg_attr(feature = "serializable", derive(Serialize, Deserialize))]
pub(super) struct PendingAutoAdvance {
    /// The screen it will advance past.
    pub(super) screen: HostScreen,
    /// When the countdown started.
    pub(super) since: crate::time::Timestamp,
    /// How long the countdown runs.
    pub(super) delay: Duration,
}

/// Alarm that advances a host-paced screen once its [`crate::options::AutoAdvance`] delay
/// runs out: a "Next" the game issues to itself.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AutoAdvanceAlarm {
    /// The screen the alarm was scheduled from. Like a host's "Next", it is
    /// ignored once the game has moved past that screen.
    pub(super) screen: HostScreen,
    /// [`Game::auto_advance_epoch`] when the alarm was scheduled. A pause and
    /// resume on the same screen schedules a fresh alarm, and this tells the
    /// older one apart.
    pub(super) epoch: u64,
}

impl Game {
    /// The alarm that advances the current screen, when that screen waits for
    /// the host and is set to auto-advance, and the host hasn't paused it.
    pub(super) fn auto_advance_alarm(&self) -> Option<(AlarmMessage, Duration)> {
        if !self.auto_advance_running {
            return None;
        }

        let delays = self.options.auto_advance;
        let delay = match &self.state {
            State::TeamDisplay => delays.team_display,
            State::Slide(current_slide) if current_slide.state.in_last_phase() => match &current_slide.state {
                // An info slide with a duration of its own leaves on its own timer.
                SlideState::InfoSlide(info_slide) if info_slide.duration().is_some() => None,
                SlideState::InfoSlide(_) => delays.info_slide,
                _ => delays.results,
            },
            State::Leaderboard(_) => delays.leaderboard,
            State::WaitingScreen | State::Slide(_) | State::Done => None,
        }?;

        Some((
            AutoAdvanceAlarm {
                screen: self.current_host_screen(),
                epoch: self.auto_advance_epoch,
            }
            .into(),
            delay,
        ))
    }

    /// Passes on the one alarm a handler leaves behind: the one it scheduled
    /// itself or, failing that, the auto-advance for a screen the game has
    /// just arrived at. One at most, because a host may hold a single alarm
    /// at a time, a later one replacing the earlier.
    ///
    /// `before` is the screen, and whether auto-advance was on, from before the
    /// handler ran. The host hears about a countdown that starts, and about
    /// auto-advance being switched.
    pub(super) fn schedule_alarm<F: TunnelFinder, S: ScheduleMessageFn>(
        &mut self,
        (screen_before, running_before): (HostScreen, bool),
        scheduled: Option<(AlarmMessage, Duration)>,
        schedule_message: S,
        tick: impl Tick,
        tunnel_finder: F,
    ) {
        let scheduled = scheduled.or_else(|| {
            if self.current_host_screen() == screen_before {
                None
            } else {
                self.auto_advance_alarm()
            }
        });

        let counting_down =
            if let Some((AlarmMessage::AutoAdvance(AutoAdvanceAlarm { screen, .. }), delay)) = &scheduled {
                self.auto_advance_pending = Some(PendingAutoAdvance {
                    screen: *screen,
                    since: tick.now(),
                    delay: *delay,
                });
                true
            } else {
                false
            };

        if counting_down || self.auto_advance_running != running_before {
            self.watchers.announce_specific(
                ValueKind::Host,
                &UpdateMessage::AutoAdvance(self.auto_advance_status(tick.now())).into(),
                tunnel_finder,
            );
        }

        if let Some((alarm, delay)) = scheduled {
            schedule_message(alarm, delay);
        }
    }

    /// Whether auto-advance is on, and the countdown on the current screen.
    pub(super) fn auto_advance_status(&self, now: crate::time::Timestamp) -> AutoAdvanceStatus {
        let next = self
            .auto_advance_pending
            .filter(|pending| self.auto_advance_running && pending.screen == self.current_host_screen())
            .map(|pending| NextAdvance {
                screen: pending.screen,
                remaining: pending.delay.saturating_sub(now.duration_since(pending.since)),
                delay: pending.delay,
            });

        AutoAdvanceStatus {
            running: self.auto_advance_running,
            next,
        }
    }
}
