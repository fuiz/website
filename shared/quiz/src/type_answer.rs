//! An answer to type.

use std::collections::HashSet;
use std::time::Duration;

use garde::Validate;
use serde::{Deserialize, Serialize};
use serde_with::DurationMilliSeconds;

use crate::{
    Media,
    settings::Settings,
    text::{composed, plain, tidy_dashes},
    uploaded,
};

/// Configuration for a type answer slide
///
/// Contains all the settings and content for a single type answer question,
/// including the question text, media, timing, and acceptable answers.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Validate)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(rename = "TypeAnswerConfig", optional_fields = nullable))]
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
    /// Time before the answers are displayed.
    /// `None` means host-paced: the host must manually advance.
    #[garde(custom(|val, ctx: &Settings| ctx.question.validate_introduce_question(val)))]
    #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
    #[cfg_attr(feature = "ts", ts(as = "Option<u64>"))]
    pub introduce_question: Option<Duration>,
    /// Time where players can answer the question.
    /// `None` means host-paced: no timer, host advances manually.
    #[garde(custom(|val, ctx: &Settings| ctx.question.validate_time_limit(val)))]
    #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
    #[cfg_attr(feature = "ts", ts(as = "Option<u64>"))]
    pub time_limit: Option<Duration>,
    /// Maximum number of points awarded the question, decreases linearly to half the amount by the end of the slide
    #[garde(skip)]
    pub points_awarded: u64,
    /// List of acceptable text answers for this question
    #[garde(length(max = ctx.type_answer.max_answer_count),
        inner(length(chars, max = ctx.answer_text.max_length))
    )]
    pub answers: Vec<String>,
    /// Whether answer matching should be case-sensitive
    #[garde(skip)]
    #[serde(default)]
    pub case_sensitive: bool,
}

/// What is left of an answer once everything is gone that says nothing about it (see [`plain`]).
pub fn cleaned(answer: &str, case_sensitive: bool) -> String {
    let answer = plain(answer);
    if case_sensitive { answer } else { answer.to_lowercase() }
}

/// Whether two answers are one and the same. Something blank is no answer at all.
pub fn is_same(one: &str, other: &str, case_sensitive: bool) -> bool {
    let (one, other) = (cleaned(one, case_sensitive), cleaned(other, case_sensitive));
    !one.is_empty() && composed(&one) == composed(&other)
}

/// Whether what was typed is one of the accepted answers.
pub fn is_right(typed: &str, accepted: &[String], case_sensitive: bool) -> bool {
    accepted.iter().any(|accepted| is_same(accepted, typed, case_sensitive))
}

impl SlideConfig {
    /// The accepted answers as the host wrote them, one per spelling the slide
    /// tells apart: "Paris" and "paris" are one answer to a case-insensitive
    /// slide, so it is shown once, in the host's first wording. Older pages
    /// compare what was typed with these and know nothing of odd spaces and
    /// dashes, so those are put right here.
    pub fn accepted(&self) -> Vec<String> {
        let mut seen = HashSet::new();
        self.answers
            .iter()
            .filter(|answer| seen.insert(cleaned(answer, self.case_sensitive)))
            .map(|answer| tidy_dashes(answer))
            .filter(|answer| !answer.is_empty())
            .collect()
    }

    /// The right answer in words. Every accepted spelling would read as a list of
    /// alternatives, so the first one the host wrote stands for them.
    pub fn describe_right(&self) -> Option<String> {
        self.accepted().into_iter().next()
    }
}

#[cfg(test)]
#[cfg_attr(coverage_nightly, coverage(off))]
mod tests {
    use super::*;

    fn takes(accepted: &str, typed: &str, case_sensitive: bool) -> bool {
        is_right(typed, &["Lutetia".to_owned(), accepted.to_owned()], case_sensitive)
    }

    #[test]
    fn what_looks_the_same_is_right() {
        for (accepted, typed) in [
            ("Don't", "Don\u{2019}t"),
            ("-5", "\u{2212}5"),
            ("New York", " New\u{A0} York"),
            ("Café", "Cafe\u{301}"),
        ] {
            assert!(takes(accepted, typed, true), "{typed} for {accepted}");
            assert!(takes(typed, accepted, true), "{accepted} for {typed}");
        }
        assert!(!takes("New York", "NewYork", false));
        assert!(!takes("Don't", "Dont", false));
    }

    #[test]
    fn case_counts_only_where_the_host_says() {
        assert!(takes("Paris", "paris", false));
        assert!(!takes("Paris", "paris", true));
    }

    #[test]
    fn blank_is_never_right() {
        assert!(!takes(" ", "", false));
        assert!(!takes(" ", "  ", false));
    }
}
