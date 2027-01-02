//! Things to put in order.

use std::{
    cell::{Cell, RefCell},
    rc::Rc,
};

use adw::prelude::*;
use fuiz_client::view::{Answer, Asked, AxisLabels};
use gtk::{
    gdk,
    glib::{self, clone},
};

use super::{
    multiple_choice::{palette, symbol},
    parts::{column, paragraph, row, stage, submit_button, text},
};
use crate::{
    game::{Game, Shown},
    words::say,
};

/// The things in the order they are in now. Each keeps its place from before they were sorted, which
/// its colour and symbol go by.
#[derive(Clone)]
struct Sorted {
    list: gtk::Box,
    tiles: Rc<RefCell<Vec<Tile>>>,
    /// Which one is being dragged, by its place from before.
    dragged: Rc<Cell<Option<usize>>>,
}

#[derive(Clone)]
struct Tile {
    id: usize,
    text: String,
    row: gtk::Box,
    up: gtk::Button,
    down: gtk::Button,
}

impl Sorted {
    fn new(items: &[String], shown: &Shown) -> Self {
        let sorted = Self {
            list: column(8),
            tiles: Rc::default(),
            dragged: Rc::default(),
        };
        for (id, item) in items.iter().enumerate() {
            let tile = sorted.tile(id, item, shown);
            sorted.list.append(&tile.row);
            sorted.tiles.borrow_mut().push(tile);
        }
        sorted.refresh();
        sorted
    }

    fn tile(&self, id: usize, item: &str, shown: &Shown) -> Tile {
        let tile = row(8);
        tile.set_css_classes(&["answer", "movable", &palette(id)]);
        tile.append(&symbol(id, shown, 32));
        let words = text(item);
        words.set_hexpand(true);
        words.set_xalign(0.0);
        words.set_justify(gtk::Justification::Left);
        tile.append(&words);
        let button = |icon: &str, what: &str, by: isize| {
            let button = gtk::Button::builder()
                .icon_name(icon)
                .tooltip_text(format!("{what}: {item}"))
                .valign(gtk::Align::Center)
                .css_classes(["flat", "circular", "move"])
                .build();
            let sorted = self.clone();
            button.connect_clicked(move |_| {
                if let Some(to) = sorted.place(id).and_then(|from| from.checked_add_signed(by)) {
                    sorted.put(id, to);
                }
            });
            tile.append(&button);
            button
        };
        let up = button("fuiz-arrow-up-symbolic", &say("move_up"), -1);
        let down = button("fuiz-arrow-down-symbolic", &say("move_down"), 1);
        self.make_draggable(id, &tile);
        Tile {
            id,
            text: item.into(),
            row: tile,
            up,
            down,
        }
    }

    /// Lets it be dragged, and makes room for another that is dragged over it.
    fn make_draggable(&self, id: usize, tile: &gtk::Box) {
        let source = gtk::DragSource::builder().actions(gdk::DragAction::MOVE).build();
        source.connect_prepare(|source, x, y| {
            let tile = source.widget()?;
            source.set_icon(Some(&gtk::WidgetPaintable::new(Some(&tile))), x as i32, y as i32);
            Some(gdk::ContentProvider::for_value(&true.to_value()))
        });
        let dragged = self.dragged.clone();
        source.connect_drag_begin(move |source, _| {
            dragged.set(Some(id));
            if let Some(tile) = source.widget() {
                tile.add_css_class("held");
            }
        });
        let dragged = self.dragged.clone();
        source.connect_drag_end(move |source, _, _| {
            dragged.set(None);
            if let Some(tile) = source.widget() {
                tile.remove_css_class("held");
            }
        });
        tile.add_controller(source);

        let target = gtk::DropTarget::new(glib::Type::BOOL, gdk::DragAction::MOVE);
        let sorted = self.clone();
        target.connect_enter(move |_, _, _| {
            if let Some(dragged) = sorted.dragged.get()
                && let Some(to) = sorted.place(id)
            {
                sorted.put(dragged, to);
            }
            gdk::DragAction::MOVE
        });
        target.connect_drop(|_, _, _, _| true);
        tile.add_controller(target);
    }

    fn place(&self, id: usize) -> Option<usize> {
        self.tiles.borrow().iter().position(|tile| tile.id == id)
    }

    /// Moves one to another place, and those between along.
    fn put(&self, id: usize, to: usize) {
        let Some(from) = self.place(id) else { return };
        {
            let mut tiles = self.tiles.borrow_mut();
            if from == to || to >= tiles.len() {
                return;
            }
            let tile = tiles.remove(from);
            tiles.insert(to, tile.clone());
            let before = to.checked_sub(1).map(|before| tiles[before].row.clone());
            self.list.reorder_child_after(&tile.row, before.as_ref());
        }
        self.refresh();
    }

    /// The first can't go up, nor the last down.
    fn refresh(&self) {
        let tiles = self.tiles.borrow();
        for (place, tile) in tiles.iter().enumerate() {
            tile.up.set_sensitive(place > 0);
            tile.down.set_sensitive(place + 1 < tiles.len());
        }
    }
}

/// The question, with the things under it.
pub fn ask(asked: &Asked, items: &[String], labels: &AxisLabels, shown: &Shown, game: &Rc<Game>) -> gtk::Widget {
    let sorted = Sorted::new(items, shown);
    let submit = submit_button();
    submit.set_sensitive(true);
    submit.connect_clicked(clone!(
        #[weak]
        game,
        #[strong(rename_to = tiles)]
        sorted.tiles,
        move |_| {
            let order = tiles.borrow().iter().map(|tile| tile.text.clone()).collect();
            game.answer(Answer::Texts(order));
        }
    ));
    let mut controls: Vec<gtk::Widget> = labels.from.as_deref().map(paragraph).into_iter().collect();
    controls.push(sorted.list.upcast());
    controls.extend(labels.to.as_deref().map(paragraph));
    stage(asked, shown.show_answers, &controls, &submit, game)
}

/// Things in some order, to look at, in the colours they had while they were sorted.
pub fn listed(items: &[String], sorted_from: &[String], shown: &Shown) -> gtk::Widget {
    let list = column(6);
    let mut left: Vec<Option<&String>> = sorted_from.iter().map(Some).collect();
    for (place, item) in items.iter().enumerate() {
        // The same thing can be there twice
        let before = left.iter().position(|other| *other == Some(item));
        if let Some(before) = before {
            left[before] = None;
        }
        let before = before.unwrap_or(place);
        let tile = row(8);
        tile.set_css_classes(&["answer", "small", &palette(before)]);
        tile.append(&symbol(before, shown, 24));
        tile.append(&text(item));
        list.append(&tile);
    }
    adw::Clamp::builder().maximum_size(520).child(&list).build().upcast()
}
