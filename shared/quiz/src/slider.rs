//! A number to find on a line.

use fuiz_protocol::slides::slider::Range;
use std::time::Duration;

use garde::Validate;
use serde::{Deserialize, Serialize};
use serde_with::DurationMilliSeconds;

use crate::{Media, settings::Settings, uploaded};

/// Configuration for a slider slide
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Validate)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(rename = "SliderConfig", optional_fields = nullable))]
#[garde(context(Settings as ctx))]
pub struct SlideConfig {
    /// The question title, represents what's being asked
    #[garde(length(chars, min = ctx.question.min_title_length, max = ctx.question.max_title_length))]
    pub title: String,
    /// Accompanying media
    #[garde(custom(uploaded))]
    pub media: Option<Media>,
    /// Why the right answer is right, shown with the results. It is only ever
    /// sent along with them, so a player can't read it early.
    #[garde(length(chars, max = ctx.question.max_explanation_length))]
    #[serde(default)]
    pub explanation: Option<String>,
    /// Duration of the slide-announcement intro shown before the question: an
    /// animation naming the question type and its scoring. Absent means a
    /// default duration; `null` is host-paced (skip manually); a value auto-advances
    /// after it. The host can always skip early.
    #[garde(custom(|val, ctx: &Settings| ctx.question.validate_introduce_slide(val)))]
    #[serde(
        default = "crate::default_introduce_slide",
        with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>"
    )]
    #[cfg_attr(feature = "ts", ts(as = "Option<u64>"))]
    pub introduce_slide: Option<Duration>,
    /// Time before the slider is displayed.
    /// `None` means host-paced: the host must manually advance.
    #[garde(custom(|val, ctx: &Settings| ctx.question.validate_introduce_question(val)))]
    #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
    #[cfg_attr(feature = "ts", ts(as = "Option<u64>"))]
    pub introduce_question: Option<Duration>,
    /// Time where players can move the slider.
    /// `None` means host-paced: no timer, host advances manually.
    #[garde(custom(|val, ctx: &Settings| ctx.question.validate_time_limit(val)))]
    #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
    #[cfg_attr(feature = "ts", ts(as = "Option<u64>"))]
    pub time_limit: Option<Duration>,
    /// Maximum number of points awarded, decreasing linearly to half by the end of the slide
    #[garde(skip)]
    pub points_awarded: u64,
    /// The span the slider covers and the granularity it moves in
    #[garde(custom(validate_range))]
    #[serde(default)]
    pub range: Range,
    /// The value that earns points
    #[garde(skip)]
    pub correct: f64,
    /// How far from `correct` still counts as correct. `0` demands an exact hit.
    #[garde(skip)]
    #[serde(default)]
    pub tolerance: f64,
    /// Unit displayed next to the value, e.g. `%`, `kg`, `deg C`
    #[garde(length(chars, max = ctx.slider.max_unit_length))]
    #[serde(default)]
    pub unit: Option<String>,
}

/// Sliver of a step by which a computed stop may miss the number it stands for:
/// `0.3 / 0.1` comes out just below 3, and `3 * 0.1` just above 0.3.
const STEP_SLACK: f64 = 1e-6;

/// How many decimals a number is written with, leaving out the noise of floats.
pub fn decimals_of(value: f64) -> usize {
    let text = format!("{value:.6}");
    text.trim_end_matches('0')
        .split_once('.')
        .map_or(0, |(_, fraction)| fraction.len())
}

fn validate_range(range: &Range, ctx: &Settings) -> garde::Result {
    match stops(range) {
        None => Err(garde::Error::new("slider range must have max >= min and step > 0")),
        Some(steps) if steps > ctx.slider.max_steps => Err(garde::Error::new(format!(
            "slider has {steps} stops, more than the maximum of {}",
            ctx.slider.max_steps
        ))),
        Some(_) => Ok(()),
    }
}

/// How many values can be selected, or `None` when the range is degenerate.
pub fn stops(range: &Range) -> Option<usize> {
    if !range.min.is_finite() || !range.max.is_finite() || !range.step.is_finite() {
        return None;
    }
    if range.step <= 0.0 || range.max < range.min {
        return None;
    }
    let count = ((range.max - range.min) / range.step + STEP_SLACK).floor();
    (count.is_finite() && count >= 0.0).then(|| count as usize + 1)
}

/// How many decimals the stops on a range need, taken from the step and from where it starts: a
/// slider of tenths reads "3.4", not "3.4000000000000004", and whole steps from 0.5 stop at 1.5,
/// not at 2.
pub fn decimals(range: &Range) -> usize {
    decimals_of(range.step).max(decimals_of(range.min))
}

/// Clamps a value into the range and snaps it to the nearest stop.
///
/// Snapping means every recorded answer is one of the values the slider can actually stop on, so
/// the results never have more bars than there are [`stops`], whatever a client posts.
pub fn snap(value: f64, range: &Range) -> f64 {
    if !value.is_finite() {
        return range.min;
    }
    let clamped = value.clamp(range.min, range.max);
    let index = ((clamped - range.min) / range.step).round();
    let snapped = range.min + index * range.step;
    // A range whose span isn't a whole number of steps (0..7 by 2) tops out
    // at 6; rounding 7 up to 8 would invent a stop the slider can't reach.
    if snapped > range.max + range.step * STEP_SLACK {
        range.min + (index - 1.0).max(0.0) * range.step
    } else {
        snapped.min(range.max)
    }
}

/// Whether a value is close enough to the right one.
///
/// Stops are computed as `min + index * step`, so 2.3 on a 0.1 grid comes out as
/// 2.3000000000000003. That is what the sliver of a step is for.
pub fn is_right(value: f64, correct: f64, tolerance: f64, range: &Range) -> bool {
    (value - correct).abs() <= tolerance + range.step * STEP_SLACK
}

impl SlideConfig {
    /// A value in words: with its unit, and as many decimals as it needs.
    pub fn describe(&self, value: f64) -> String {
        // The right answer or the tolerance can be finer than the steps.
        let decimals = decimals(&self.range).max(decimals_of(value));
        // Adding zero turns "-0" into "0".
        let number = format!("{:.decimals$}", value + 0.0);
        match self.unit.as_deref() {
            // "20 km" but "20%", as the website writes them.
            Some(unit) if unit.starts_with(char::is_alphabetic) => format!("{number}\u{a0}{unit}"),
            Some(unit) => format!("{number}{unit}"),
            None => number,
        }
    }

    /// The right one in words, with how far off still counts.
    pub fn describe_right(&self) -> String {
        let correct = self.describe(self.correct);
        if self.tolerance > 0.0 {
            format!("{correct} ± {}", self.describe(self.tolerance))
        } else {
            correct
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
    fn answers_are_described_to_the_step_not_the_float() {
        let range = Range {
            min: 0.0,
            max: 1.0,
            step: 0.1,
        };
        let config = config(range, 0.5, 0.1);
        // 0.1 * 3 is 0.30000000000000004 in floating point.
        assert_eq!(config.describe(snap(0.3, &range)), "0.3");
        assert_eq!(config.describe_right(), ("0.5 ± 0.1"));
    }

    #[test]
    fn numbers_finer_than_the_steps_are_described_in_full() {
        let range = |min, step| Range { min, max: 100.0, step };
        let halves = config(range(0.5, 1.0), 3.5, 0.5);
        assert_eq!(halves.describe(1.5), "1.5");
        assert_eq!(halves.describe_right(), ("3.5 ± 0.5"));
        let tenths = config(range(0.0, 0.1), 3.24, 0.05);
        assert_eq!(tenths.describe_right(), ("3.24 ± 0.05"));
        assert_eq!(tenths.describe(-0.0), "0.0");
        assert_eq!(config(range(0.0, 10.0), 20.0, 0.0).describe(20.0), "20");
    }

    #[test]
    fn a_unit_in_letters_stands_apart_from_its_number() {
        for (unit, described) in [("km", "20\u{a0}km"), ("%", "20%"), ("°C", "20°C")] {
            let mut config = config(Range::default(), 20.0, 0.0);
            config.unit = Some(unit.to_owned());
            assert_eq!(config.describe(20.0), described);
        }
    }

    #[test]
    fn every_tenth_is_right_for_itself_and_wrong_for_its_neighbours() {
        let range = Range {
            min: 0.0,
            max: 10.0,
            step: 0.1,
        };
        for tenths in 0..=100_i32 {
            // Parsed from text, the way a quiz file spells it.
            let correct: f64 = format!("{}.{}", tenths / 10, tenths % 10).parse().unwrap();
            let config = config(range, correct, 0.0);
            assert!(takes(&config, snap(correct, &range)), "{correct} is right");
            for neighbour in [tenths - 1, tenths + 1] {
                let neighbour = f64::from(neighbour) / 10.0;
                assert!(!takes(&config, neighbour), "{neighbour} isn't {correct}");
            }
        }
    }

    #[test]
    fn the_edge_of_the_tolerance_counts() {
        let range = Range {
            min: 0.0,
            max: 10.0,
            step: 0.1,
        };
        for tenths in 2..=98_i32 {
            let config = config(range, f64::from(tenths) / 10.0, 0.2);
            for (offset, right) in [(-3, false), (-2, true), (2, true), (3, false)] {
                let answer = snap(f64::from(tenths + offset) / 10.0, &range);
                // Past either end the answer is clamped back onto the range.
                if (0..=100).contains(&(tenths + offset)) {
                    assert_eq!(takes(&config, answer), right, "{answer} for {tenths}/10");
                }
            }
        }
    }

    #[test]
    fn snap_clamps_and_rounds_to_the_step_grid() {
        let range = Range {
            min: 0.0,
            max: 10.0,
            step: 2.0,
        };
        assert_value(snap(-5.0, &range), 0.0);
        assert_value(snap(100.0, &range), 10.0);
        assert_value(snap(3.4, &range), 4.0);
        assert_value(snap(2.9, &range), 2.0);
    }

    #[test]
    fn the_last_stop_can_be_picked_whatever_the_step() {
        // 0.3 / 0.1 and 3 * 0.1 both miss the number they stand for.
        let range = Range {
            min: 0.0,
            max: 0.3,
            step: 0.1,
        };
        assert_value(snap(0.3, &range), 0.3);
        assert_eq!(stops(&range), Some(4));
        for tenths in 1..=100_i32 {
            let max = f64::from(tenths) / 10.0;
            let range = Range {
                min: 0.0,
                max,
                step: 0.1,
            };
            assert_value(snap(max, &range), max);
            assert!(snap(max, &range) <= max);
        }
    }

    #[test]
    fn snap_never_exceeds_max_on_a_ragged_grid() {
        // 0..7 in steps of 2 stops at 6; a value of 7 must not snap to 8.
        let range = Range {
            min: 0.0,
            max: 7.0,
            step: 2.0,
        };
        assert_value(snap(7.0, &range), 6.0);
        assert_value(snap(100.0, &range), 6.0);
    }

    #[test]
    fn steps_rejects_degenerate_ranges() {
        assert!(
            stops(&Range {
                min: 0.0,
                max: 1.0,
                step: 0.0
            })
            .is_none()
        );
        assert!(
            stops(&Range {
                min: 5.0,
                max: 1.0,
                step: 1.0
            })
            .is_none()
        );
        assert_eq!(
            stops(&Range {
                min: 0.0,
                max: 10.0,
                step: 1.0
            }),
            Some(11)
        );
    }

    #[test]
    fn tolerance_widens_the_correct_band() {
        let exact = config(Range::default(), 50.0, 0.0);
        assert!(takes(&exact, 50.0));
        assert!(!takes(&exact, 51.0));

        let loose = config(Range::default(), 50.0, 5.0);
        assert!(takes(&loose, 45.0));
        assert!(takes(&loose, 55.0));
        assert!(!takes(&loose, 56.0));
    }

    fn takes(slide: &SlideConfig, value: f64) -> bool {
        is_right(value, slide.correct, slide.tolerance, &slide.range)
    }
}
