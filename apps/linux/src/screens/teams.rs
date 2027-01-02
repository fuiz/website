//! Finding teammates, and the team that came of it.

use std::{cell::RefCell, rc::Rc};

use adw::prelude::*;
use gtk::glib::{self, clone};

use super::{
    multiple_choice::palette,
    parts::{centred, column, paragraph, question, scrolling},
};
use crate::{
    game::Game,
    words::{say, say_with},
};

/// Every colour but the last, which is black and reads as no colour at all.
const COLOURS: u32 = 7;

/// Where a player says whom to play with. It stays as it is while the server looks for someone, with
/// what was typed.
#[derive(Clone)]
pub struct Picker {
    /// All of it.
    pub root: gtk::Widget,
    chosen: adw::WrapBox,
    search: gtk::Box,
    entry: adw::EntryRow,
    /// Why nobody was found, or that there is nothing left to do.
    note: gtk::Label,
    found: gtk::ListBox,
    /// How many were chosen before.
    count: Rc<RefCell<usize>>,
}

/// What the server says about it.
pub struct Picked<'a> {
    /// Those chosen.
    pub selected: &'a [String],
    /// How many can be.
    pub most: u32,
    /// Who the last search may have meant.
    pub suggestions: &'a [String],
    /// Whether it found nobody.
    pub not_found: bool,
    /// Who is asking, whom a search leaves out.
    pub own_name: &'a str,
}

impl Picker {
    /// One with nobody chosen.
    pub fn new() -> Self {
        let chosen = adw::WrapBox::builder()
            .child_spacing(8)
            .line_spacing(8)
            .align(0.5)
            .build();
        let entry = adw::EntryRow::builder()
            .title(say("type_teammate_name"))
            .show_apply_button(false)
            .build();
        let fields = gtk::ListBox::builder()
            .selection_mode(gtk::SelectionMode::None)
            .css_classes(["boxed-list"])
            .build();
        fields.append(&entry);
        let button = gtk::Button::builder()
            .label(say("search"))
            .halign(gtk::Align::Center)
            .css_classes(["suggested-action", "pill"])
            .sensitive(false)
            .build();
        entry.connect_changed(clone!(
            #[weak]
            button,
            move |entry| button.set_sensitive(!entry.text().trim().is_empty())
        ));
        button.connect_clicked(clone!(
            #[weak]
            entry,
            move |_| entry.emit_by_name::<()>("entry-activated", &[])
        ));
        let search = column(12);
        search.append(&fields);
        search.append(&button);
        let note = gtk::Label::builder()
            .css_classes(["paragraph"])
            .wrap(true)
            .justify(gtk::Justification::Center)
            .accessible_role(gtk::AccessibleRole::Status)
            .build();
        let found = gtk::ListBox::builder()
            .selection_mode(gtk::SelectionMode::None)
            .css_classes(["boxed-list"])
            .build();

        let all = column(18);
        all.set_valign(gtk::Align::Center);
        for margin in ["margin-top", "margin-bottom", "margin-start", "margin-end"] {
            all.set_property(margin, 24);
        }
        let parts: [&gtk::Widget; 6] = [
            &question(&say("choose_teammates")),
            &paragraph(&say("choose_teammates_desc")),
            chosen.upcast_ref(),
            search.upcast_ref(),
            note.upcast_ref(),
            found.upcast_ref(),
        ];
        for part in parts {
            all.append(part);
        }
        Self {
            root: scrolling(&adw::Clamp::builder().maximum_size(420).child(&all).build()),
            chosen,
            search,
            entry,
            note,
            found,
            count: Rc::default(),
        }
    }

    /// Lets this game's server look for whoever is typed.
    pub fn search_in(&self, game: &Rc<Game>) {
        self.entry.connect_entry_activated(clone!(
            #[weak]
            game,
            move |entry| {
                let name = entry.text();
                if !name.trim().is_empty() {
                    game.search_teammate(name.trim());
                }
            }
        ));
    }

    /// Shows what the server says.
    pub fn show(&self, picked: &Picked, game: &Rc<Game>) {
        while let Some(chip) = self.chosen.first_child() {
            self.chosen.remove(&chip);
        }
        for name in picked.selected {
            self.chosen.append(&chip(name, game));
        }
        self.chosen.set_visible(!picked.selected.is_empty());

        // Found and chosen, so the field is free for the next name
        let more = picked.selected.len() > self.count.replace(picked.selected.len());
        if more {
            self.entry.set_text("");
        }
        let full = picked.selected.len() >= picked.most as usize;
        self.search.set_visible(!full);

        let typed = self.entry.text().trim().to_lowercase();
        let note = if full {
            say("waiting_host")
        } else if picked.not_found && !typed.is_empty() {
            say(if picked.own_name.to_lowercase().starts_with(&typed) {
                "teammate_is_you"
            } else {
                "teammate_not_found"
            })
        } else {
            String::new()
        };
        self.note.set_label(&note);
        self.note.set_visible(!note.is_empty());

        self.found.remove_all();
        for name in picked.suggestions {
            let row = adw::ActionRow::builder()
                .use_markup(false)
                .title(name)
                .activatable(true)
                .build();
            row.add_suffix(&gtk::Image::from_icon_name("fuiz-add-symbolic"));
            row.connect_activated(clone!(
                #[weak]
                game,
                #[strong]
                name,
                move |_| game.search_teammate(&name)
            ));
            self.found.append(&row);
        }
        self.found.set_visible(!full && !picked.suggestions.is_empty());
        if !full {
            self.entry.grab_focus();
        }
    }
}

/// Someone chosen, who can be taken off again.
fn chip(name: &str, game: &Rc<Game>) -> gtk::Button {
    let content = adw::ButtonContent::builder()
        .label(name)
        .icon_name("fuiz-close-symbolic")
        .build();
    let chip = gtk::Button::builder()
        .child(&content)
        .tooltip_text(say_with("remove_teammate", &[("name", name)]))
        .css_classes(["chip"])
        .build();
    let name = name.to_owned();
    chip.connect_clicked(clone!(
        #[weak]
        game,
        move |_| game.deselect_teammate(&name)
    ));
    chip
}

/// The team someone is on. Each has a colour, so teammates can spot each other's screens.
pub fn team(name: &str, teammates: &[String]) -> gtk::Widget {
    let banner = gtk::Label::builder()
        .label(name)
        .wrap(true)
        .wrap_mode(gtk::pango::WrapMode::WordChar)
        .justify(gtk::Justification::Center)
        .css_classes(["answer", "team", &palette(colour(name))])
        .build();
    let mut parts = vec![question(&say("find_your_team")), banner.upcast()];
    if !teammates.is_empty() {
        parts.push(question(&teammates.join("\n")));
        parts.push(paragraph(&say("first_answer_counts")));
    }
    centred(&parts)
}

/// It comes from the name, so every screen and phone on the team agrees on it.
fn colour(team: &str) -> usize {
    let sum = team
        .chars()
        .fold(0, |sum, letter| (sum * 31 + u32::from(letter)) % 1_000_003);
    (sum % COLOURS) as usize
}

#[cfg(test)]
mod tests {
    use super::*;

    /// As the website does it, in `teamPalette.ts`.
    #[test]
    fn a_team_has_the_colour_it_has_on_phones() {
        assert_eq!(colour("Brave Otters"), 0);
        assert_eq!(colour("Équipe 🦊"), 4);
    }
}
