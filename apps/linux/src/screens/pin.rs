//! A spot on a picture.

use std::{cell::Cell, f64::consts::PI, rc::Rc};

use adw::prelude::*;
use fuiz_client::view::{Answer, Asked, Media, PinPoint, PinShape};
use gtk::{
    cairo, gdk,
    glib::{self, clone},
};

use super::parts::{column, dock, page, question, submit_button};
use crate::{
    game::Game,
    server::Server,
    words::{say, say_with},
};

/// How large the round part of the pin is.
const HEAD: f64 = 13.0;

/// How far an arrow key moves the pin, as a part of the picture.
const STEP: f64 = 0.02;

/// A picture with what is drawn on it.
struct Board {
    frame: gtk::AspectFrame,
    drawing: gtk::DrawingArea,
    pin: Rc<Cell<Option<PinPoint>>>,
}

impl Board {
    /// `target` is left as it is, and the rest of the picture is darkened.
    fn new(media: Option<&Media>, pin: Option<PinPoint>, target: Option<PinShape>, server: &Server) -> Self {
        let picture = gtk::Picture::builder()
            .can_shrink(true)
            .content_fit(gtk::ContentFit::Fill)
            .build();
        let pin = Rc::new(Cell::new(pin));
        let drawing = gtk::DrawingArea::builder().css_classes(["pin"]).build();
        drawing.set_draw_func(clone!(
            #[strong]
            pin,
            move |drawing, context, width, height| {
                let size = (f64::from(width), f64::from(height));
                // It only fails if there is no more memory for it
                let _ = target.as_ref().map(|target| draw_target(context, target, size));
                let _ = pin.get().map(|pin| draw_pin(context, pin, size, &drawing.color()));
            }
        ));
        let layers = gtk::Overlay::builder()
            .child(&picture)
            .css_classes(["picture"])
            .overflow(gtk::Overflow::Hidden)
            .build();
        layers.add_overlay(&drawing);
        // Takes the shape of the picture, so that a part of one is the same part of the other
        let frame = gtk::AspectFrame::builder().child(&layers).obey_child(false).build();
        if let Some(media) = media.cloned() {
            let server = server.clone();
            glib::spawn_future_local(clone!(
                #[weak]
                picture,
                #[weak]
                frame,
                async move {
                    if let Some(texture) = server.picture(&media).await {
                        frame.set_ratio(texture.width() as f32 / texture.height() as f32);
                        picture.set_paintable(Some(&texture));
                    }
                }
            ));
        }
        Self { frame, drawing, pin }
    }

    /// Lets the pin be put somewhere, and calls `put` when it was.
    fn let_pick(&self, put: impl Fn(PinPoint) + 'static) {
        let (pin, drawing) = (self.pin.clone(), self.drawing.downgrade());
        let put = Rc::new(move |x: f64, y: f64| {
            let point = PinPoint {
                x: x.clamp(0.0, 1.0),
                y: y.clamp(0.0, 1.0),
            };
            pin.set(Some(point));
            put(point);
            if let Some(drawing) = drawing.upgrade() {
                drawing.queue_draw();
            }
        });
        self.drawing.set_focusable(true);
        self.drawing.set_cursor_from_name(Some("crosshair"));

        // A press puts it there, and it follows until it is let go
        let press = gtk::GestureDrag::new();
        let follow = clone!(
            #[strong]
            put,
            move |press: &gtk::GestureDrag, by: (f64, f64)| {
                if let (Some(drawing), Some((x, y))) = (press.widget(), press.start_point()) {
                    drawing.grab_focus();
                    put(
                        (x + by.0) / f64::from(drawing.width()),
                        (y + by.1) / f64::from(drawing.height()),
                    );
                }
            }
        );
        press.connect_drag_begin(clone!(
            #[strong]
            follow,
            move |press, _, _| follow(press, (0.0, 0.0))
        ));
        press.connect_drag_update(move |press, x, y| follow(press, (x, y)));
        self.drawing.add_controller(press);

        let keys = gtk::EventControllerKey::new();
        let pin = self.pin.clone();
        keys.connect_key_pressed(move |_, key, _, _| {
            let (x, y) = match key {
                gdk::Key::Left => (-STEP, 0.0),
                gdk::Key::Right => (STEP, 0.0),
                gdk::Key::Up => (0.0, -STEP),
                gdk::Key::Down => (0.0, STEP),
                _ => return glib::Propagation::Proceed,
            };
            let from = pin.get().unwrap_or(PinPoint { x: 0.5, y: 0.5 });
            put(from.x + x, from.y + y);
            glib::Propagation::Stop
        });
        self.drawing.add_controller(keys);
    }
}

fn draw_target(context: &cairo::Context, target: &PinShape, (width, height): (f64, f64)) -> Result<(), cairo::Error> {
    context.rectangle(0.0, 0.0, width, height);
    context.new_sub_path();
    match target {
        PinShape::Rectangle {
            x,
            y,
            width: across,
            height: down,
        } => context.rectangle(x * width, y * height, across * width, down * height),
        PinShape::Ellipse {
            center,
            radius_x,
            radius_y,
        } => {
            context.save()?;
            context.translate(center.x * width, center.y * height);
            context.scale(radius_x * width, radius_y * height);
            context.arc(0.0, 0.0, 1.0, 0.0, 2.0 * PI);
            context.restore()?;
            context.close_path();
        }
        PinShape::Polygon { points } => {
            for point in points {
                context.line_to(point.x * width, point.y * height);
            }
            context.close_path();
        }
    }
    context.set_fill_rule(cairo::FillRule::EvenOdd);
    context.set_source_rgba(0.08, 0.06, 0.12, 0.52);
    context.fill_preserve()?;
    // White on a dark edge can be seen on any picture
    context.set_line_width(6.0);
    context.stroke_preserve()?;
    context.set_source_rgb(1.0, 1.0, 1.0);
    context.set_line_width(3.0);
    context.stroke()
}

/// A marker with its tip on the spot. Near the top it hangs down from there, as it would be cut off.
fn draw_pin(
    context: &cairo::Context,
    pin: PinPoint,
    (width, height): (f64, f64),
    colour: &gdk::RGBA,
) -> Result<(), cairo::Error> {
    context.save()?;
    context.translate(pin.x * width, pin.y * height);
    if pin.y * height < 3.5 * HEAD {
        context.scale(1.0, -1.0);
    }
    context.move_to(0.0, 0.0);
    context.arc(0.0, -2.0 * HEAD, HEAD, 0.85 * PI, 2.15 * PI);
    context.close_path();
    context.set_line_join(cairo::LineJoin::Round);
    context.set_source_rgb(1.0, 1.0, 1.0);
    context.set_line_width(5.0);
    context.stroke_preserve()?;
    context.set_source_color(colour);
    context.fill()?;
    context.arc(0.0, -2.0 * HEAD, 0.4 * HEAD, 0.0, 2.0 * PI);
    context.set_source_rgb(1.0, 1.0, 1.0);
    context.fill()?;
    context.restore()
}

/// The question, with the picture to put a pin on.
pub fn ask(asked: &Asked, game: &Rc<Game>) -> gtk::Widget {
    let board = Board::new(asked.media.as_ref(), None, None, &game.server);
    board.frame.set_vexpand(true);
    let hint = gtk::Label::builder()
        .label(say("pin_place_hint"))
        .wrap(true)
        .css_classes(["paragraph"])
        .build();
    let submit = submit_button();
    board.let_pick(clone!(
        #[weak]
        hint,
        #[weak]
        submit,
        #[weak(rename_to = drawing)]
        board.drawing,
        move |point| {
            hint.set_label(&say("pin_move_hint"));
            submit.set_sensitive(true);
            let percent = |part: f64| format!("{:.0}", part * 100.0);
            let place = say_with("pin_position", &[("x", &percent(point.x)), ("y", &percent(point.y))]);
            drawing.update_property(&[gtk::accessible::Property::Description(&place)]);
        }
    ));
    submit.connect_clicked(clone!(
        #[weak]
        game,
        #[strong(rename_to = pin)]
        board.pin,
        move |_| {
            if let Some(pin) = pin.get() {
                game.answer(Answer::Point(pin));
            }
        }
    ));
    let content = column(18);
    content.set_margin_top(18);
    content.set_margin_start(18);
    content.set_margin_end(18);
    content.append(&question(&asked.question));
    content.append(&board.frame);
    page(&content, &dock(&[hint.upcast(), submit.upcast()]))
}

/// The picture with a pin, a place where it should be, or both, to look at.
pub fn shown(asked: &Asked, pin: Option<PinPoint>, target: Option<&PinShape>, game: &Game) -> gtk::Widget {
    let board = Board::new(asked.media.as_ref(), pin, target.cloned(), &game.server);
    board.frame.set_height_request(260);
    board.frame.upcast()
}
