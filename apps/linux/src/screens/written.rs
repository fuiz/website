//! Questions answered in the players' own words.

use std::{cell::RefCell, rc::Rc};

use adw::prelude::*;
use fuiz_client::view::{Answer, Asked};
use gtk::glib::{self, clone};

use super::parts::{paragraph, stage, submit_button};
use crate::{
    game::{Game, Shown},
    words::say,
};

/// What is asked for.
pub struct Wanted<'a> {
    /// What goes in a field.
    pub field: &'a str,
    /// How many there can be.
    pub most: u32,
    /// How many characters one can have.
    pub longest: u32,
    /// What to say about that above them.
    pub hint: Option<String>,
    /// Makes an answer of what was written, which is at least one text.
    pub answer: fn(Vec<String>) -> Answer,
}

/// The fields, each with what there is to remove it.
type Fields = Rc<RefCell<Vec<(adw::EntryRow, gtk::Button)>>>;

/// The question, with a field or more under it.
pub fn ask(asked: &Asked, wanted: &Wanted, shown: &Shown, game: &Rc<Game>) -> gtk::Widget {
    let fields = Fields::default();
    let list = gtk::ListBox::builder()
        .selection_mode(gtk::SelectionMode::None)
        .css_classes(["boxed-list"])
        .build();
    let more = adw::ButtonRow::builder()
        .title(say("add_another"))
        .start_icon_name("fuiz-add-symbolic")
        .build();
    let submit = submit_button();

    let send = clone!(
        #[weak]
        game,
        #[strong]
        fields,
        #[strong(rename_to = answer)]
        wanted.answer,
        move || {
            let texts = filled(&fields);
            if !texts.is_empty() {
                game.answer(answer(texts));
            }
        }
    );
    submit.connect_clicked(clone!(
        #[strong]
        send,
        move |_| send()
    ));

    let (most, longest) = (wanted.most as usize, wanted.longest as i32);
    let refresh = clone!(
        #[strong]
        fields,
        #[weak]
        more,
        #[weak]
        submit,
        move || {
            submit.set_sensitive(!filled(&fields).is_empty());
            let fields = fields.borrow();
            more.set_visible(fields.len() < most);
            for (_, remove) in &*fields {
                remove.set_visible(fields.len() > 1);
            }
        }
    );
    let title = wanted.field.to_owned();
    let add = clone!(
        #[weak]
        list,
        move || {
            let field = adw::EntryRow::builder().title(&title).max_length(longest).build();
            let remove = gtk::Button::builder()
                .icon_name("fuiz-bin-symbolic")
                .tooltip_text(say("delete_answer"))
                .valign(gtk::Align::Center)
                .css_classes(["flat"])
                .build();
            field.add_suffix(&remove);
            field.connect_changed(clone!(
                #[strong]
                refresh,
                move |_| refresh()
            ));
            field.connect_entry_activated(clone!(
                #[strong]
                send,
                move |_| send()
            ));
            // Ready to be typed in
            field.connect_map(|field| {
                field.grab_focus();
            });
            remove.connect_clicked(clone!(
                #[strong]
                fields,
                #[strong]
                refresh,
                #[weak]
                list,
                #[weak]
                field,
                move |_| {
                    fields.borrow_mut().retain(|(other, _)| *other != field);
                    list.remove(&field);
                    refresh();
                }
            ));
            list.insert(&field, fields.borrow().len() as i32);
            fields.borrow_mut().push((field, remove));
            refresh();
        }
    );
    list.append(&more);
    add();
    more.connect_activated(move |_| add());

    let mut controls: Vec<gtk::Widget> = wanted.hint.as_deref().map(paragraph).into_iter().collect();
    controls.push(list.upcast());
    stage(asked, shown.show_answers, &controls, &submit, game)
}

/// What was written, without the fields left empty.
fn filled(fields: &Fields) -> Vec<String> {
    let fields = fields.borrow();
    let texts = fields.iter().map(|(field, _)| field.text().trim().to_owned());
    texts.filter(|text| !text.is_empty()).collect()
}

/// A single answer, which has to match. A second space between two words is a slip no one sees.
pub fn to_match(texts: &[String]) -> Answer {
    Answer::Text(texts.join(" ").split_whitespace().collect::<Vec<_>>().join(" "))
}
