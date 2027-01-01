//! One or more right answers among a few.

use fuiz_protocol::{game::RecapChoice, slides::multiple_choice::AnswerMode};
use std::time::Duration;

use garde::Validate;
use serde::{Deserialize, Serialize};
use serde_with::DurationMilliSeconds;

use crate::{Media, TextOrMedia, in_words, settings::Settings, uploaded, valid_content};

/// Configuration for a multiple choice question slide
///
/// This struct defines all the parameters needed to create and present
/// a multiple choice question, including timing, content, scoring, and
/// the available answer options.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Validate)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(rename = "MultipleChoiceConfig", optional_fields = nullable))]
#[garde(context(Settings as ctx))]
pub struct SlideConfig {
    /// The question text that will be displayed to players
    #[garde(length(chars, min = ctx.question.min_title_length, max = ctx.question.max_title_length))]
    pub title: String,
    /// Optional media content (images, etc.) to accompany the question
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
    /// Duration to display the question before revealing answer options.
    /// `None` means host-paced: the host must manually advance.
    #[garde(custom(|val, ctx: &Settings| ctx.question.validate_introduce_question(val)))]
    #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
    #[cfg_attr(feature = "ts", ts(as = "Option<u64>"))]
    pub introduce_question: Option<Duration>,
    /// Duration players have to select their answer once options are revealed.
    /// `None` means host-paced: no timer, host advances manually.
    #[garde(custom(|val, ctx: &Settings| ctx.question.validate_time_limit(val)))]
    #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
    #[cfg_attr(feature = "ts", ts(as = "Option<u64>"))]
    pub time_limit: Option<Duration>,
    /// Maximum points awarded for a correct answer (decreases linearly over time)
    #[garde(skip)]
    pub points_awarded: u64,
    /// The available answer choices for this question
    #[garde(length(max = ctx.multiple_choice.max_answer_count), dive)]
    pub answers: Vec<AnswerChoice>,
    /// Whether the question accepts single or multiple answer selections
    #[garde(skip)]
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional, as = "Option<_>"))]
    pub answer_mode: AnswerMode,
}

/// Represents a single answer option in a multiple choice question
///
/// Each answer choice contains the content to display and whether
/// it is a correct answer to the question.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Validate)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[garde(context(Settings as ctx))]
pub struct AnswerChoice {
    /// Whether this answer choice is correct
    #[garde(skip)]
    pub correct: bool,
    /// The content of this answer choice (text or media)
    #[garde(custom(valid_content))]
    pub content: TextOrMedia,
}

impl AnswerChoice {
    /// The same as messages have it in a player's recap.
    pub fn to_message<'a, S: From<&'a str>>(&'a self) -> RecapChoice<S> {
        RecapChoice {
            content: self.content.to_message(),
            correct: self.correct,
        }
    }
}

/// How much of the points some picks earn, from 0 to 1. `right` says of each choice whether it is.
///
/// Where several can be picked, each right one brings its share, and a wrong one costs as much.
pub fn credit(picks: &[usize], right: &[bool], mode: AnswerMode) -> f64 {
    let is_right = |pick: &usize| right.get(*pick).copied().unwrap_or_default();
    match mode {
        AnswerMode::SingleAnswer => match picks {
            [pick] if is_right(pick) => 1.0,
            _ => 0.0,
        },
        AnswerMode::MultipleAnswers => {
            let to_find = right.iter().filter(|right| **right).count();
            if to_find == 0 {
                return 0.0;
            }
            let found = picks.iter().filter(|pick| is_right(pick)).count();
            let wrong = picks.len() - found;
            ((found as f64 - wrong as f64) / to_find as f64).max(0.0)
        }
    }
}

impl SlideConfig {
    /// Of each choice, whether it is right.
    pub fn right(&self) -> Vec<bool> {
        self.answers.iter().map(|answer| answer.correct).collect()
    }

    /// Some picks in words, in the order of the choices.
    pub fn describe(&self, picks: &[usize]) -> String {
        let words = |pick: &usize| in_words(self.answers.get(*pick).map(|answer| &answer.content), *pick);
        let mut picks = picks.to_vec();
        picks.sort_unstable();
        picks.iter().map(words).collect::<Vec<_>>().join(", ")
    }

    /// The right ones in words, if there are any.
    pub fn describe_right(&self) -> Option<String> {
        let right: Vec<usize> = (0..self.answers.len())
            .filter(|index| self.answers[*index].correct)
            .collect();
        (!right.is_empty()).then(|| self.describe(&right))
    }
}

#[cfg(test)]
#[cfg_attr(coverage_nightly, coverage(off))]
mod tests {
    use super::*;

    #[track_caller]
    fn earns(picks: &[usize], mode: AnswerMode, expected: f64) {
        let credit = credit(picks, &[true, false, true, false], mode);
        assert!(
            (credit - expected).abs() < 1e-9,
            "{picks:?} earn {expected}, got {credit}"
        );
    }

    #[test]
    fn a_single_answer_is_right_or_wrong() {
        for (picks, expected) in [
            (&[0_usize][..], 1.0),
            (&[1], 0.0),
            (&[], 0.0),
            (&[0, 2], 0.0),
            (&[9], 0.0),
        ] {
            earns(picks, AnswerMode::SingleAnswer, expected);
        }
    }

    #[test]
    fn several_answers_share_the_points_and_wrong_ones_cost() {
        for (picks, expected) in [
            (&[0_usize, 2][..], 1.0),
            (&[0], 0.5),
            (&[0, 1], 0.0),
            (&[0, 1, 2], 0.5),
            (&[1, 3], 0.0),
            (&[], 0.0),
        ] {
            earns(picks, AnswerMode::MultipleAnswers, expected);
        }
    }
}
