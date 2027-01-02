//! The second half of a brainstorm: everyone votes for the ideas they like.

use std::rc::Rc;

use adw::prelude::*;
use fuiz_client::view::{Answer, Asked};
use gtk::glib::{self, clone};

use super::parts::{paragraph, stage, submit_button};
use crate::{
    game::{Game, Shown},
    words::{say, say_with},
};

/// The ideas, to be picked from.
pub fn ask(asked: &Asked, ideas: &[String], most: u32, shown: &Shown, game: &Rc<Game>) -> gtk::Widget {
    // Nobody can give more votes than there are ideas
    let most = ideas.len().min(most as usize);
    let list = gtk::ListBox::builder()
        .selection_mode(gtk::SelectionMode::None)
        .css_classes(["boxed-list"])
        .build();
    let checks: Rc<Vec<gtk::CheckButton>> = Rc::new(
        ideas
            .iter()
            .map(|idea| {
                let check = gtk::CheckButton::builder().valign(gtk::Align::Center).build();
                let row = adw::ActionRow::builder()
                    .use_markup(false)
                    .title(idea)
                    .activatable_widget(&check)
                    .build();
                row.add_prefix(&check);
                list.append(&row);
                check
            })
            .collect(),
    );
    let submit = submit_button();
    for check in &*checks {
        // With a single vote, picking another idea moves it there
        if most == 1 && *check != checks[0] {
            check.set_group(Some(&checks[0]));
        }
        check.connect_toggled(clone!(
            #[weak]
            checks,
            #[weak]
            submit,
            move |_| {
                let count = picked(&checks).len();
                submit.set_sensitive(count > 0);
                if most > 1 {
                    submit.set_label(&format!("{} ({count}/{most})", say("submit")));
                    for check in &*checks {
                        check.set_sensitive(check.is_active() || count < most);
                    }
                }
            }
        ));
    }
    submit.connect_clicked(clone!(
        #[weak]
        game,
        #[strong]
        checks,
        move |_| game.answer(Answer::Picks(picked(&checks)))
    ));
    let hint = paragraph(&say_with("brainstorm_vote_hint", &[("count", &most.to_string())]));
    stage(asked, shown.show_answers, &[hint, list.upcast()], &submit, game)
}

fn picked(checks: &[gtk::CheckButton]) -> Vec<u32> {
    let places = (0..).zip(checks).filter(|(_, check)| check.is_active());
    places.map(|(place, _)| place).collect()
}
