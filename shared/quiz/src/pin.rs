//! A spot to find on a picture.

use fuiz_protocol::slides::pin::{Point, Shape};
use std::time::Duration;

use garde::Validate;
use serde::{Deserialize, Serialize};
use serde_with::DurationMilliSeconds;

use crate::{Media, settings::Settings, uploaded};

/// Configuration for a pin slide
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Validate)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(rename = "PinConfig", optional_fields = nullable))]
#[garde(context(Settings as ctx))]
pub struct SlideConfig {
    /// The question title, represents what's being asked
    #[garde(length(chars, min = ctx.question.min_title_length, max = ctx.question.max_title_length))]
    pub title: String,
    /// The image players pin on. Without it there is nothing to aim at, so the
    /// client always supplies one.
    #[garde(custom(uploaded))]
    pub media: Option<Media>,
    /// Why the right answer is right, shown with the results. It is only ever
    /// sent along with them, so a player can't read it early.
    #[garde(length(chars, max = ctx.question.max_explanation_length))]
    #[serde(default)]
    pub explanation: Option<String>,
    /// Duration of the slide-announcement intro shown before the question.
    /// Absent means a default duration; `null` means host-paced.
    #[garde(custom(|val, ctx: &Settings| ctx.question.validate_introduce_slide(val)))]
    #[serde(
        default = "crate::default_introduce_slide",
        with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>"
    )]
    #[cfg_attr(feature = "ts", ts(as = "Option<u64>"))]
    pub introduce_slide: Option<Duration>,
    /// Time before the image becomes pinnable.
    /// `None` means host-paced: the host must manually advance.
    #[garde(custom(|val, ctx: &Settings| ctx.question.validate_introduce_question(val)))]
    #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
    #[cfg_attr(feature = "ts", ts(as = "Option<u64>"))]
    pub introduce_question: Option<Duration>,
    /// Time where players can drop their pin.
    /// `None` means host-paced: no timer, host advances manually.
    #[garde(custom(|val, ctx: &Settings| ctx.question.validate_time_limit(val)))]
    #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
    #[cfg_attr(feature = "ts", ts(as = "Option<u64>"))]
    pub time_limit: Option<Duration>,
    /// Maximum number of points awarded, decreasing linearly to half by the end
    /// of the slide. Drop-pin slides collect opinions and use `0`.
    #[garde(skip)]
    #[serde(default)]
    pub points_awarded: u64,
    /// The region that earns points. `None` turns this into a drop pin: every
    /// placement is equally valid and nothing scores.
    #[garde(custom(valid_area))]
    #[serde(default)]
    pub correct_area: Option<Shape>,
}

/// Allowance for rounding at a shape's edge, far below a pixel: `0.1 + 0.2` is
/// more than 0.3, which would leave out a pin placed exactly on the line.
const EDGE_SLACK: f64 = 1e-9;

/// Sorts a pair so a shape drawn right-to-left or bottom-to-top still describes
/// the box the author dragged out.
fn ordered(a: f64, b: f64) -> (f64, f64) {
    if a <= b { (a, b) } else { (b, a) }
}

/// Even-odd ray casting: counts how many edges a ray to the right crosses.
fn contains_in_polygon(points: &[Point], probe: Point) -> bool {
    if points.len() < 3 {
        return false;
    }
    let mut inside = false;
    let mut previous = points[points.len() - 1];
    for current in points {
        // Only edges that straddle the probe's row can be crossed.
        if (current.y > probe.y) != (previous.y > probe.y) {
            let span = previous.y - current.y;
            if span != 0.0 {
                let crossing_x = (previous.x - current.x) * (probe.y - current.y) / span + current.x;
                if probe.x < crossing_x {
                    inside = !inside;
                }
            }
        }
        previous = *current;
    }
    inside
}

#[allow(clippy::ref_option)] // What garde gives
fn valid_area(area: &Option<Shape>, limits: &Settings) -> garde::Result {
    let Some(Shape::Polygon { points }) = area else {
        return Ok(());
    };
    let most = limits.pin.max_polygon_points;
    if (3..=most).contains(&points.len()) {
        Ok(())
    } else {
        Err(garde::Error::new(format!("an outline has to have 3 to {most} points")))
    }
}

/// Pulls a point back inside the picture.
///
/// Infinities clamp to the nearest edge like any other out-of-range value;
/// only NaN, which `clamp` would propagate, falls back to the middle.
pub fn on_picture(point: Point) -> Point {
    let inside = |value: f64| if value.is_nan() { 0.5 } else { value.clamp(0.0, 1.0) };
    Point {
        x: inside(point.x),
        y: inside(point.y),
    }
}

/// Whether a point is inside the area that is right.
///
/// A degenerate shape (zero width, a collapsed outline) contains nothing,
/// which is the safe reading: nobody scores rather than everybody.
pub fn is_right(point: Point, area: &Shape) -> bool {
    match area {
        Shape::Rectangle { x, y, width, height } => {
            let (left, right) = ordered(*x, x + width);
            let (top, bottom) = ordered(*y, y + height);
            point.x >= left - EDGE_SLACK
                && point.x <= right + EDGE_SLACK
                && point.y >= top - EDGE_SLACK
                && point.y <= bottom + EDGE_SLACK
        }
        Shape::Ellipse {
            center,
            radius_x,
            radius_y,
        } => {
            if !(radius_x.is_finite() && radius_y.is_finite()) || *radius_x <= 0.0 || *radius_y <= 0.0 {
                return false;
            }
            let dx = (point.x - center.x) / radius_x;
            let dy = (point.y - center.y) / radius_y;
            dx * dx + dy * dy <= 1.0 + EDGE_SLACK
        }
        Shape::Polygon { points } => contains_in_polygon(points, point),
    }
}

/// Whether an area is too thin to hit, as when it was never drawn.
pub fn is_degenerate(area: &Shape) -> bool {
    const THIN: f64 = 1e-4;
    match area {
        Shape::Rectangle { width, height, .. } => width.abs() < THIN || height.abs() < THIN,
        Shape::Ellipse { radius_x, radius_y, .. } => *radius_x < THIN || *radius_y < THIN,
        Shape::Polygon { points } => points.len() < 3,
    }
}

#[cfg(test)]
#[cfg_attr(coverage_nightly, coverage(off))]
mod tests {
    use super::*;

    fn ellipse(x: f64, y: f64, rx: f64, ry: f64) -> Shape {
        Shape::Ellipse {
            center: Point { x, y },
            radius_x: rx,
            radius_y: ry,
        }
    }

    #[test]
    fn an_ellipse_uses_independent_radii() {
        // Drawn over a wide image: half as tall as it is wide in normalised
        // space, which is a circle on screen.
        let shape = ellipse(0.5, 0.5, 0.2, 0.1);
        assert!(is_right(Point { x: 0.68, y: 0.5 }, &shape));
        assert!(is_right(Point { x: 0.5, y: 0.58 }, &shape));
        assert!(!is_right(Point { x: 0.5, y: 0.65 }, &shape));
        assert!(!is_right(Point { x: 0.72, y: 0.5 }, &shape));
    }

    #[test]
    fn a_rectangle_covers_its_box() {
        let shape = Shape::Rectangle {
            x: 0.2,
            y: 0.3,
            width: 0.4,
            height: 0.2,
        };
        assert!(is_right(Point { x: 0.2, y: 0.3 }, &shape));
        assert!(is_right(Point { x: 0.6, y: 0.5 }, &shape));
        assert!(is_right(Point { x: 0.4, y: 0.4 }, &shape));
        assert!(!is_right(Point { x: 0.19, y: 0.4 }, &shape));
        assert!(!is_right(Point { x: 0.4, y: 0.51 }, &shape));
    }

    #[test]
    fn a_pin_exactly_on_the_edge_is_inside() {
        // 0.1 + 0.2 is a hair over 0.3, and so is the other way round.
        let shape = Shape::Rectangle {
            x: 0.3,
            y: 0.0,
            width: -0.1,
            height: 0.3,
        };
        assert!(is_right(Point { x: 0.1 + 0.2, y: 0.1 }, &shape));
        assert!(is_right(Point { x: 0.2, y: 0.1 + 0.2 }, &shape));
        assert!(is_right(Point { x: 0.6, y: 0.5 }, &ellipse(0.5, 0.5, 0.1, 0.1)));
    }

    #[test]
    fn a_rectangle_dragged_backwards_still_covers_its_box() {
        // Dragging up and to the left gives negative width and height.
        let shape = Shape::Rectangle {
            x: 0.6,
            y: 0.5,
            width: -0.4,
            height: -0.2,
        };
        assert!(is_right(Point { x: 0.4, y: 0.4 }, &shape));
        assert!(!is_right(Point { x: 0.1, y: 0.4 }, &shape));
    }

    #[test]
    fn a_polygon_uses_its_outline() {
        // A triangle over the top-left half of the image.
        let shape = Shape::Polygon {
            points: vec![
                Point { x: 0.0, y: 0.0 },
                Point { x: 1.0, y: 0.0 },
                Point { x: 0.0, y: 1.0 },
            ],
        };
        assert!(is_right(Point { x: 0.2, y: 0.2 }, &shape));
        assert!(!is_right(Point { x: 0.8, y: 0.8 }, &shape));
    }

    #[test]
    fn a_concave_polygon_excludes_its_notch() {
        // An arrowhead: the notch between the barbs is outside the shape.
        let shape = Shape::Polygon {
            points: vec![
                Point { x: 0.5, y: 0.0 },
                Point { x: 1.0, y: 1.0 },
                Point { x: 0.5, y: 0.7 },
                Point { x: 0.0, y: 1.0 },
            ],
        };
        assert!(is_right(Point { x: 0.5, y: 0.4 }, &shape));
        assert!(!is_right(Point { x: 0.5, y: 0.9 }, &shape), "the notch is outside");
    }

    #[test]
    fn degenerate_shapes_contain_nothing() {
        assert!(!is_right(Point { x: 0.5, y: 0.5 }, &ellipse(0.5, 0.5, 0.0, 0.2)));
        assert!(!is_right(
            Point { x: 0.5, y: 0.5 },
            &Shape::Polygon {
                points: vec![Point { x: 0.0, y: 0.0 }, Point { x: 1.0, y: 1.0 }]
            }
        ));
        assert!(
            !is_right(Point { x: 0.5, y: 0.5 }, &ellipse(0.5, 0.5, f64::NAN, 0.2)),
            "a non-finite radius must not swallow the image"
        );
    }
}
