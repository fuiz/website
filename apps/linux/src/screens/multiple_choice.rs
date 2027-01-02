//! A question with some choices, of which one or more are right, or none is wrong.

use std::{cell::RefCell, collections::BTreeSet, rc::Rc};

use adw::prelude::*;
use fuiz_client::view::{Answer, AnswerMode, Asked, TextOrMedia};
use gtk::glib::{self, clone};

use super::parts::{column, dock, page, paragraph, picture, row, scrolling, submit_button, text, with_picture};
use crate::{
    game::{Game, Shown},
    look::LOOK,
    words::say,
};

/// The symbol of the choice at this place.
pub fn symbol(place: usize, shown: &Shown, size: i32) -> gtk::Image {
    let name = LOOK.symbol(shown.symbols.as_deref(), place);
    gtk::Image::builder()
        .icon_name(format!("fuiz-{name}-symbolic"))
        .pixel_size(size)
        .build()
}

/// What gives something the colour of the choice at this place.
pub fn palette(place: usize) -> String {
    format!("palette-{}", place % LOOK.answers.len())
}

/// Four of the symbols, for the screen before the question.
pub fn symbols(shown: &Shown) -> gtk::Widget {
    let row = row(12);
    row.set_halign(gtk::Align::Center);
    for place in 0..4 {
        let image = symbol(place, shown, 36);
        image.set_css_classes(&["answer", "symbol", &palette(place)]);
        row.append(&image);
    }
    row.upcast()
}

/// What is on a choice: its symbol, and its words or picture if they may be seen.
fn face(place: usize, choice: Option<&TextOrMedia>, small: bool, shown: &Shown, game: &Game) -> gtk::Box {
    let face = row(12);
    if !small {
        face.set_valign(gtk::Align::Center);
    }
    let size = match choice {
        _ if small => 24,
        Some(_) => 48,
        None => 96,
    };
    face.append(&symbol(place, shown, size));
    match choice {
        Some(TextOrMedia::Text(words)) => {
            let words = text(words);
            words.set_hexpand(!small);
            face.append(&words);
        }
        Some(TextOrMedia::Media(media)) => {
            let picture = picture(media, &game.server);
            picture.set_height_request(if small { 60 } else { 100 });
            picture.set_hexpand(!small);
            face.append(&picture);
        }
        None => face.set_halign(gtk::Align::Center),
    }
    face
}

/// A choice to look at, in small.
fn tile(place: usize, choice: Option<&TextOrMedia>, shown: &Shown, game: &Game) -> gtk::Widget {
    let tile = gtk::Box::builder()
        .css_classes(["answer", "small", &palette(place)])
        .build();
    tile.append(&face(place, choice, true, shown, game));
    tile.upcast()
}

/// Several of those, by their places.
pub fn tiles<'a>(
    choices: impl Iterator<Item = (usize, Option<&'a TextOrMedia>)>,
    shown: &Shown,
    game: &Game,
) -> gtk::Widget {
    let row = adw::WrapBox::builder()
        .child_spacing(8)
        .line_spacing(8)
        .align(0.5)
        .build();
    for (place, choice) in choices {
        row.append(&tile(place, choice, shown, game));
    }
    row.upcast()
}

/// A box that is ticked while the choice it is on is picked.
fn check() -> gtk::Widget {
    gtk::Image::builder()
        .icon_name("fuiz-check-symbolic")
        .pixel_size(20)
        .css_classes(["check"])
        .halign(gtk::Align::Center)
        .valign(gtk::Align::Center)
        .build()
        .upcast()
}

/// The choices, each with what is on it, as tall as the window lets them be.
#[derive(Clone)]
struct Tiles {
    grid: gtk::Grid,
    tiles: Rc<Vec<(gtk::Button, gtk::Box)>>,
}

impl Tiles {
    fn new(tiles: Vec<(gtk::Button, gtk::Box)>) -> Self {
        let grid = gtk::Grid::builder()
            .row_homogeneous(true)
            .column_homogeneous(true)
            .column_spacing(12)
            .row_spacing(12)
            .build();
        for (button, _) in &tiles {
            button.set_hexpand(true);
            button.set_vexpand(true);
            grid.attach(button, 0, 0, 1, 1);
        }
        let tiles = Self {
            grid,
            tiles: Rc::new(tiles),
        };
        tiles.arrange(true);
        tiles
    }

    /// Puts them in two columns if the window is wide enough for that.
    fn arrange(&self, wide: bool) {
        let count = i32::try_from(self.tiles.len()).unwrap_or(i32::MAX);
        // Three share the screen evenly, so none looks like the one to pick
        let columns = if wide && count != 3 { 2 } else { 1 };
        let orientation = if wide && count <= 4 {
            gtk::Orientation::Vertical
        } else {
            gtk::Orientation::Horizontal
        };
        for ((button, face), place) in self.tiles.iter().zip(0..) {
            // An odd one out takes the whole row rather than leaving a hole beside it
            let alone = place % columns == 0 && place + 1 == count;
            self.grid.remove(button);
            self.grid.attach(
                button,
                place % columns,
                place / columns,
                if alone { columns } else { 1 },
                1,
            );
            face.set_orientation(orientation);
        }
    }

    /// The page they are on, which arranges them anew whenever it gets narrow or wide.
    fn fitted(&self, page: &gtk::Widget) -> gtk::Widget {
        let narrow = adw::Breakpoint::new(adw::BreakpointCondition::new_length(
            adw::BreakpointConditionLengthType::MaxWidth,
            560.0,
            adw::LengthUnit::Sp,
        ));
        let (fewer, more) = (self.clone(), self.clone());
        narrow.connect_apply(move |_| fewer.arrange(false));
        narrow.connect_unapply(move |_| more.arrange(true));
        let fitted = adw::BreakpointBin::builder()
            .child(page)
            .width_request(300)
            .height_request(150)
            .build();
        fitted.add_breakpoint(narrow);
        fitted.upcast()
    }
}

/// The question, to be answered now.
pub fn ask(
    asked: &Asked,
    choices: &[Option<TextOrMedia>],
    mode: AnswerMode,
    shown: &Shown,
    game: &Rc<Game>,
) -> gtk::Widget {
    let content = column(18);
    content.set_margin_top(18);
    content.set_margin_bottom(18);
    content.set_margin_start(18);
    content.set_margin_end(18);
    if shown.show_answers {
        for part in with_picture(asked, true, game) {
            content.append(&part);
        }
    }

    let several = mode == AnswerMode::MultipleAnswers;
    let picked = Rc::new(RefCell::new(BTreeSet::new()));
    let submit = submit_button();
    let longest = choices.iter().flatten().map(|choice| match choice {
        TextOrMedia::Text(text) => text.chars().count(),
        TextOrMedia::Media(_) => 0,
    });
    let brief = longest.max().unwrap_or(0) <= 24;
    let mut tiles = Vec::new();
    for (place, choice) in choices.iter().enumerate() {
        let choice = choice.as_ref().filter(|_| shown.show_answers);
        let face = face(place, choice, false, shown, game);
        if several {
            face.append(&check());
        }
        let classes = ["answer", &palette(place), if brief { "brief" } else { "long" }];
        let pick = place as u32;
        let button: gtk::Button = if several {
            let button = gtk::ToggleButton::builder().child(&face).css_classes(classes).build();
            button.connect_toggled(clone!(
                #[strong]
                picked,
                #[weak]
                submit,
                move |button| {
                    let mut picked = picked.borrow_mut();
                    if button.is_active() {
                        picked.insert(pick);
                    } else {
                        picked.remove(&pick);
                    }
                    submit.set_sensitive(!picked.is_empty());
                }
            ));
            button.upcast()
        } else {
            let button = gtk::Button::builder().child(&face).css_classes(classes).build();
            button.connect_clicked(clone!(
                #[weak]
                game,
                move |_| game.answer(Answer::Pick(pick))
            ));
            button
        };
        tiles.push((button, face));
    }
    let tiles = Tiles::new(tiles);
    content.append(&tiles.grid);
    let screen = scrolling(&adw::Clamp::builder().maximum_size(1000).child(&content).build());
    if !several {
        return tiles.fitted(&screen);
    }
    submit.connect_clicked(clone!(
        #[weak]
        game,
        move |_| {
            let picks = picked.borrow().iter().copied().collect();
            game.answer(Answer::Picks(picks));
        }
    ));
    let hint = paragraph(&say("select_all_that_apply"));
    tiles.fitted(&page(&screen, &dock(&[hint, submit.upcast()])))
}
