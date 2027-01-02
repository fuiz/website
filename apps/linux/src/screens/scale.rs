//! How much something applies, from one number to another.

use std::rc::Rc;

use adw::prelude::*;
use fuiz_client::view::{Answer, Asked, ScaleLabels, ScaleStyle};
use gtk::glib::{self, clone};

use super::parts::{centred, column, paragraph, question, row, with_picture};
use crate::game::{Game, Shown};

/// The question, with a button for each number under it.
pub fn ask(
    asked: &Asked,
    points: &[i64],
    labels: &ScaleLabels,
    style: ScaleStyle,
    shown: &Shown,
    game: &Rc<Game>,
) -> gtk::Widget {
    let buttons = adw::WrapBox::builder()
        .child_spacing(8)
        .line_spacing(8)
        .align(0.5)
        .build();
    // With few of them, they can be larger
    let size = if points.len() > 7 { "small-point" } else { "point" };
    for &point in points {
        let button = gtk::Button::builder()
            .label(point.to_string())
            .css_classes(["answer", size, colour(point, style)])
            .build();
        if let Some(end) = end(point, points, labels) {
            button.set_tooltip_text(Some(end));
        }
        button.connect_clicked(clone!(
            #[weak]
            game,
            move |_| game.answer(Answer::Number(point as f64))
        ));
        buttons.append(&button);
    }
    let ends = gtk::CenterBox::new();
    let label = |text: &Option<String>| text.as_deref().map(paragraph);
    ends.set_start_widget(label(&labels.low).as_ref());
    ends.set_center_widget(label(&labels.mid).as_ref());
    ends.set_end_widget(label(&labels.high).as_ref());
    // As wide as the numbers, so that each end is under its own
    let scale = column(10);
    scale.set_halign(gtk::Align::Center);
    scale.append(&buttons);
    scale.append(&ends);

    let mut parts = with_picture(asked, shown.show_answers, game);
    parts.push(scale.upcast());
    centred(&parts)
}

/// The number someone picked, with what the host called it if it is one of the ends.
pub fn given(point: i64, points: &[i64], labels: &ScaleLabels, style: ScaleStyle) -> gtk::Widget {
    let given = row(12);
    given.set_halign(gtk::Align::Center);
    let number = gtk::Label::builder()
        .label(point.to_string())
        .css_classes(["answer", "point", colour(point, style)])
        .build();
    given.append(&number);
    if let Some(end) = end(point, points, labels) {
        given.append(&question(end));
    }
    given.upcast()
}

/// What the host called this end of the scale, if it is one.
fn end<'a>(point: i64, points: &[i64], labels: &'a ScaleLabels) -> Option<&'a str> {
    if points.first() == Some(&point) {
        labels.low.as_deref()
    } else if points.last() == Some(&point) {
        labels.high.as_deref()
    } else {
        None
    }
}

/// The colour of a number. How likely someone is to recommend something is read in three parts.
fn colour(point: i64, style: ScaleStyle) -> &'static str {
    match (style, point) {
        (ScaleStyle::Nps, 7..=8) => "palette-3",
        (ScaleStyle::Nps, 9..) => "palette-5",
        _ => "palette-0",
    }
}
