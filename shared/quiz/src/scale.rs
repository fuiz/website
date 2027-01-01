//! How much something applies, with nothing to be right about.

use fuiz_protocol::slides::scale::{self as message, Style};
use std::time::Duration;

use garde::Validate;
use serde::{Deserialize, Serialize};
use serde_with::DurationMilliSeconds;

use crate::{Media, settings::Settings, uploaded, valid_label};

/// What is written under the ends of a scale, and its middle.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(rename = "ScaleLabels", optional_fields = nullable))]
pub struct Labels {
    /// Under the lowest point, e.g. "Strongly disagree"
    pub low: Option<String>,
    /// Under the middle one, e.g. "Neutral"
    pub mid: Option<String>,
    /// Under the highest one, e.g. "Strongly agree"
    pub high: Option<String>,
}

impl Labels {
    /// The same as messages have it.
    pub fn to_message<'a, S: From<&'a str>>(&'a self) -> message::Labels<S> {
        message::Labels {
            low: self.low.as_deref().map(S::from),
            mid: self.mid.as_deref().map(S::from),
            high: self.high.as_deref().map(S::from),
        }
    }
}

impl From<message::Labels<String>> for Labels {
    fn from(message::Labels { low, mid, high }: message::Labels<String>) -> Self {
        Self { low, mid, high }
    }
}

/// Configuration for a scale slide
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Validate)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(rename = "ScaleConfig", optional_fields = nullable))]
#[garde(context(Settings as ctx))]
pub struct SlideConfig {
    /// The question title, represents what's being asked
    #[garde(length(chars, min = ctx.question.min_title_length, max = ctx.question.max_title_length))]
    pub title: String,
    /// Accompanying media
    #[garde(custom(uploaded))]
    pub media: Option<Media>,
    /// Duration of the slide-announcement intro shown before the question.
    /// Absent means a default duration; `null` means host-paced.
    #[garde(custom(|val, ctx: &Settings| ctx.question.validate_introduce_slide(val)))]
    #[serde(
        default = "crate::default_introduce_slide",
        with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>"
    )]
    #[cfg_attr(feature = "ts", ts(as = "Option<u64>"))]
    pub introduce_slide: Option<Duration>,
    /// Time before the scale is displayed.
    /// `None` means host-paced: the host must manually advance.
    #[garde(custom(|val, ctx: &Settings| ctx.question.validate_introduce_question(val)))]
    #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
    #[cfg_attr(feature = "ts", ts(as = "Option<u64>"))]
    pub introduce_question: Option<Duration>,
    /// Time where players can pick a rating.
    /// `None` means host-paced: no timer, host advances manually.
    #[garde(custom(|val, ctx: &Settings| ctx.question.validate_time_limit(val)))]
    #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
    #[cfg_attr(feature = "ts", ts(as = "Option<u64>"))]
    pub time_limit: Option<Duration>,
    /// Points awarded. Scales collect opinions, so this is `0` in practice; the
    /// field exists so every slide type announces its scoring the same way.
    #[garde(skip)]
    #[serde(default)]
    pub points_awarded: u64,
    /// Lowest point on the scale
    #[garde(skip)]
    #[serde(default = "default_min")]
    pub min: i64,
    /// Highest point on the scale
    #[garde(custom(|val: &i64, ctx: &Settings| validate_max(self.min, *val, ctx)))]
    #[serde(default = "default_max")]
    pub max: i64,
    /// Which flavour of scale to present
    #[garde(skip)]
    #[serde(default)]
    pub style: Style,
    /// Labels shown beneath the scale
    #[garde(custom(valid_labels))]
    #[serde(default)]
    pub labels: Labels,
}

fn default_min() -> i64 {
    1
}

fn default_max() -> i64 {
    5
}

fn validate_max(min: i64, max: i64, ctx: &Settings) -> garde::Result {
    // Every point becomes an entry in a list, so a scale from minus a trillion
    // would take the server down. An inverted pair is an empty scale.
    let points = i128::from(max) - i128::from(min) + 1;
    if points > i128::try_from(ctx.scale.max_points_count).unwrap_or(i128::MAX) {
        return Err(garde::Error::new(format!(
            "a scale from {min} to {max} has more than the {} allowed points",
            ctx.scale.max_points_count
        )));
    }
    let allowed = i64::try_from(ctx.scale.max_points_count).unwrap_or(i64::MAX);
    if max > allowed {
        return Err(garde::Error::new(format!(
            "scale maximum {max} exceeds the {allowed} allowed points"
        )));
    }
    Ok(())
}

fn valid_labels(labels: &Labels, limits: &Settings) -> garde::Result {
    [&labels.low, &labels.mid, &labels.high]
        .into_iter()
        .try_for_each(|label| valid_label(label.as_ref(), limits.scale.max_label_length))
}

impl SlideConfig {
    /// Every selectable point, ascending. Empty when `max < min`.
    pub fn points(&self) -> Vec<i64> {
        (self.min..=self.max).collect()
    }
}

#[cfg(test)]
#[cfg_attr(coverage_nightly, coverage(off))]
mod tests {
    use super::*;

    fn config(min: i64, max: i64, style: Style) -> SlideConfig {
        SlideConfig {
            title: "How was it?".to_string(),
            media: None,
            introduce_slide: None,
            introduce_question: None,
            time_limit: None,
            points_awarded: 0,
            min,
            max,
            style,
            labels: Labels::default(),
        }
    }

    #[test]
    fn points_span_the_configured_range() {
        assert_eq!(config(1, 5, Style::Agreement).points(), vec![1, 2, 3, 4, 5]);
        assert_eq!(config(0, 10, Style::Nps).points().len(), 11);
        assert_eq!(config(5, 1, Style::Agreement).points(), [] as [i64; 0]);
    }

    #[test]
    fn a_scale_with_too_many_points_is_refused() {
        let settings = Settings::default();
        assert!(config(0, 10, Style::Nps).validate_with(&settings).is_ok());
        assert!(config(-5, 5, Style::Agreement).validate_with(&settings).is_ok());
        assert!(config(-6, 5, Style::Agreement).validate_with(&settings).is_err());
        assert!(config(i64::MIN, 5, Style::Agreement).validate_with(&settings).is_err());
    }
}
