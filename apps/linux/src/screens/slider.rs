//! A number on a line.

use std::rc::Rc;

use adw::prelude::*;
use fuiz_client::view::{
    Answer, Asked, SliderRange,
    slider::{decimals, decimals_of, snap},
};
use gtk::glib::{self, clone};

use super::parts::{row, stage, submit_button};
use crate::{
    game::{Game, Shown},
    words::{decimal, say},
};

/// The question, with the line under it.
pub fn ask(asked: &Asked, range: SliderRange, unit: Option<&str>, shown: &Shown, game: &Rc<Game>) -> gtk::Widget {
    // The steps may end before the range does
    let last = snap(range.max, &range);
    let line = gtk::Scale::with_range(gtk::Orientation::Horizontal, range.min, last, range.step);
    line.set_hexpand(true);
    line.set_css_classes(&["line"]);
    line.set_value(snap(f64::midpoint(range.min, range.max), &range));
    line.update_property(&[gtk::accessible::Property::Label(&say("slider_value"))]);

    let value = gtk::Label::builder()
        .label(describe(line.value(), range, unit))
        .css_classes(["place", "numeric"])
        .build();
    let own_unit = unit.map(str::to_owned);
    line.connect_value_changed(clone!(
        #[weak]
        value,
        move |line| value.set_label(&describe(line.value(), range, own_unit.as_deref()))
    ));
    line.connect_change_value(move |line, _, wanted| {
        line.set_value(snap(wanted, &range));
        glib::Propagation::Stop
    });

    // A step can be too small to drag to
    let step = |icon: &str, by: f64| {
        let button = gtk::Button::builder()
            .icon_name(icon)
            .valign(gtk::Align::Center)
            .css_classes(["circular"])
            .build();
        button.connect_clicked(clone!(
            #[weak]
            line,
            move |_| line.set_value(snap(line.value() + by * range.step, &range))
        ));
        button
    };
    let controls = row(12);
    controls.append(&step("fuiz-remove-symbolic", -1.0));
    controls.append(&line);
    controls.append(&step("fuiz-add-symbolic", 1.0));

    let ends = gtk::CenterBox::builder()
        .margin_start(54)
        .margin_end(54)
        .css_classes(["dimmed"])
        .build();
    ends.set_start_widget(Some(&gtk::Label::new(Some(&describe(range.min, range, unit)))));
    ends.set_end_widget(Some(&gtk::Label::new(Some(&describe(last, range, unit)))));

    let submit = submit_button();
    submit.set_sensitive(true);
    submit.connect_clicked(clone!(
        #[weak]
        game,
        #[weak]
        line,
        move |_| game.answer(Answer::Number(snap(line.value(), &range)))
    ));
    let controls = [value.upcast(), controls.upcast(), ends.upcast()];
    stage(asked, shown.show_answers, &controls, &submit, game)
}

/// A value in words: with its unit, and as many decimals as it needs.
pub fn describe(value: f64, range: SliderRange, unit: Option<&str>) -> String {
    // The right answer and how far off still counts can be finer than the steps
    let number = decimal(value, decimals(&range).max(decimals_of(value)));
    match unit {
        // "20 km" but "20%"
        Some(unit) if unit.starts_with(char::is_alphabetic) => format!("{number}\u{a0}{unit}"),
        Some(unit) => format!("{number}{unit}"),
        None => number,
    }
}

/// The right one, with how far off still counts.
pub fn describe_right(correct: f64, tolerance: f64, range: SliderRange, unit: Option<&str>) -> String {
    let correct = describe(correct, range, unit);
    if tolerance > 0.0 {
        format!("{correct} ± {}", describe(tolerance, range, unit))
    } else {
        correct
    }
}
