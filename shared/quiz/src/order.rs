//! Things to put in order.

use fuiz_protocol::slides::order as message;
use std::time::Duration;

use garde::Validate;
use serde::{Deserialize, Serialize};
use serde_with::DurationMilliSeconds;

use crate::{Media, settings::Settings, uploaded, valid_label};

/// What the two ends of an order stand for, such as "Smallest" and "Largest".
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(optional_fields = nullable))]
pub struct AxisLabels {
    /// The end where the first item goes
    pub from: Option<String>,
    /// The other one
    pub to: Option<String>,
}

impl AxisLabels {
    /// The same as messages have it.
    pub fn to_message<'a, S: From<&'a str>>(&'a self) -> message::AxisLabels<S> {
        message::AxisLabels {
            from: self.from.as_deref().map(S::from),
            to: self.to.as_deref().map(S::from),
        }
    }
}

impl From<message::AxisLabels<String>> for AxisLabels {
    fn from(message::AxisLabels { from, to }: message::AxisLabels<String>) -> Self {
        Self { from, to }
    }
}

/// Configuration for an order question slide
///
/// Contains all the settings and content for a single order question,
/// including the question text, media, timing, items to be ordered,
/// and axis labels for the ordering interface.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Validate)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(rename = "OrderConfig", optional_fields = nullable))]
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
    /// Time before the question is displayed.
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
    /// Accompanying answers in the correct order
    #[garde(length(max = ctx.order.max_answer_count),
        inner(length(chars, max = ctx.answer_text.max_length))
    )]
    pub answers: Vec<String>,
    /// From and to labels for the order
    #[garde(custom(valid_labels))]
    pub axis_labels: AxisLabels,
}

fn valid_labels(labels: &AxisLabels, limits: &Settings) -> garde::Result {
    valid_label(labels.from.as_ref(), limits.order.max_label_length)?;
    valid_label(labels.to.as_ref(), limits.order.max_label_length)
}

/// An order in words.
pub fn describe(items: &[String]) -> String {
    items.join(" → ")
}

/// The symbol each item, now in the right order, had while players were sorting them: its place
/// back then. Someone looking for "the green one" finds it under the same symbol.
pub fn symbols(shown: &[String], right: &[String]) -> Vec<usize> {
    let mut left: Vec<Option<&String>> = shown.iter().map(Some).collect();
    let found: Option<Vec<usize>> = right
        .iter()
        .map(|item| {
            let at = left.iter().position(|other| *other == Some(item))?;
            left[at] = None;
            Some(at)
        })
        .collect();
    found.unwrap_or_else(|| (0..right.len()).collect())
}

#[cfg(test)]
mod tests {
    use super::symbols;

    #[test]
    fn two_items_that_read_the_same_keep_a_symbol_each() {
        let items = |all: [&str; 3]| all.map(str::to_owned);
        assert_eq!(symbols(&items(["B", "A", "A"]), &items(["A", "A", "B"])), [1, 2, 0]);
    }
}
