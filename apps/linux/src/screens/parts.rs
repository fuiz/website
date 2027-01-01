//! What the screens are made of.

use adw::prelude::*;
use fuiz_client::view::{Image, Media};
use gtk::glib::{self, clone};

use crate::server::Server;

/// One field to fill in on the way into a game, with what it is for above it and a button below.
#[derive(Clone)]
pub struct Form {
    /// All of it.
    pub root: gtk::Widget,
    /// The field.
    pub entry: adw::EntryRow,
    /// What was wrong with what was sent last.
    pub problem: gtk::Label,
    button: gtk::Button,
}

impl Form {
    /// An empty form.
    pub fn new(title: &str, field: &str, action: &str) -> Self {
        let heading = gtk::Label::builder()
            .label(title)
            .css_classes(["title-1"])
            .wrap(true)
            .justify(gtk::Justification::Center)
            .build();
        let problem = gtk::Label::builder()
            .css_classes(["error"])
            .wrap(true)
            .justify(gtk::Justification::Center)
            .accessible_role(gtk::AccessibleRole::Alert)
            .visible(false)
            .build();
        let entry = adw::EntryRow::builder().title(field).css_classes(["field"]).build();
        let list = gtk::ListBox::builder()
            .selection_mode(gtk::SelectionMode::None)
            .css_classes(["boxed-list"])
            .build();
        list.append(&entry);
        let button = gtk::Button::builder()
            .label(action)
            .css_classes(["suggested-action", "pill"])
            .build();
        let logo = gtk::Image::builder()
            .icon_name("fuiz-logo-symbolic")
            .pixel_size(72)
            .css_classes(["logo"])
            .build();

        // It is about what was sent, not about what is being typed now
        entry.connect_changed(clone!(
            #[weak]
            problem,
            move |_| problem.set_visible(false)
        ));

        let column = gtk::Box::builder()
            .orientation(gtk::Orientation::Vertical)
            .spacing(18)
            .build();
        for part in [
            logo.upcast_ref::<gtk::Widget>(),
            heading.upcast_ref(),
            list.upcast_ref(),
            problem.upcast_ref(),
            button.upcast_ref(),
        ] {
            column.append(part);
        }
        let root = adw::Clamp::builder()
            .maximum_size(340)
            .child(&column)
            .valign(gtk::Align::Center)
            .margin_start(24)
            .margin_end(24)
            .margin_bottom(48)
            .build();
        Self {
            root: root.upcast(),
            entry,
            problem,
            button,
        }
    }

    /// Calls `send` with what was typed once they press the button or Enter.
    pub fn connect_sent(&self, send: impl Fn(&str) + Clone + 'static) {
        let pressed = send.clone();
        self.entry.connect_entry_activated(move |entry| send(&entry.text()));
        self.button.connect_clicked(clone!(
            #[weak(rename_to = entry)]
            self.entry,
            move |_| pressed(&entry.text())
        ));
    }

    /// Whether what was typed is on its way, and nothing else can be sent.
    pub fn set_sending(&self, sending: bool) {
        self.button.set_sensitive(!sending);
        self.entry.set_editable(!sending);
    }

    /// Says what is wrong, or nothing.
    pub fn set_problem(&self, problem: &str) {
        self.problem.set_label(problem);
        self.problem.set_visible(!problem.is_empty());
    }
}

/// What a large sign can say without words.
#[derive(Clone, Copy)]
pub enum Sign {
    Right,
    Wrong,
    TimeUp,
    Waiting,
    Look,
}

/// A large sign, with what it means under it.
pub fn sign(sign: Sign, text: &str) -> gtk::Widget {
    let (icon, colour) = match sign {
        Sign::Right => ("fuiz-check-symbolic", "correct"),
        Sign::Wrong => ("fuiz-close-symbolic", "incorrect"),
        Sign::TimeUp => ("fuiz-hourglass-bottom-symbolic", "neutral"),
        Sign::Waiting => ("fuiz-hourglass-top-symbolic", "waiting"),
        Sign::Look => ("fuiz-screen-eye-symbolic", "waiting"),
    };
    let image = gtk::Image::builder()
        .icon_name(icon)
        .pixel_size(88)
        .halign(gtk::Align::Center)
        .css_classes(["sign", colour])
        .build();
    let column = gtk::Box::builder()
        .orientation(gtk::Orientation::Vertical)
        .spacing(16)
        .build();
    column.append(&image);
    column.append(&question(text));
    column.upcast()
}

/// Some parts in the middle of the screen, which scrolls if there are too many.
pub fn centred(parts: &[gtk::Widget]) -> gtk::Widget {
    let column = gtk::Box::builder()
        .orientation(gtk::Orientation::Vertical)
        .spacing(20)
        .valign(gtk::Align::Center)
        .margin_top(24)
        .margin_bottom(24)
        .margin_start(24)
        .margin_end(24)
        .build();
    for part in parts {
        column.append(part);
    }
    scrolling(&adw::Clamp::builder().maximum_size(720).child(&column).build())
}

/// Lets what doesn't fit on the screen be scrolled to.
pub fn scrolling(content: &impl IsA<gtk::Widget>) -> gtk::Widget {
    gtk::ScrolledWindow::builder()
        .hscrollbar_policy(gtk::PolicyType::Never)
        .child(content)
        .build()
        .upcast()
}

/// Large text, such as what is asked.
pub fn question(text: &str) -> gtk::Widget {
    wrapped(text, &["question"])
}

/// Ordinary text.
pub fn paragraph(text: &str) -> gtk::Widget {
    wrapped(text, &["paragraph"])
}

fn wrapped(text: &str, classes: &[&str]) -> gtk::Widget {
    gtk::Label::builder()
        .label(text)
        .wrap(true)
        .wrap_mode(gtk::pango::WrapMode::WordChar)
        .natural_wrap_mode(gtk::NaturalWrapMode::Word)
        .justify(gtk::Justification::Center)
        .css_classes(classes)
        .build()
        .upcast()
}

/// A picture of the game, as soon as it has been fetched.
pub fn picture(media: &Media, server: &Server) -> gtk::Widget {
    let Media::Image(Image::Corkboard { alt, .. } | Image::Url { alt, .. } | Image::Base64 { alt, .. }) = media;
    let picture = gtk::Picture::builder()
        .alternative_text(alt)
        .content_fit(gtk::ContentFit::Contain)
        .height_request(180)
        .vexpand(true)
        .css_classes(["picture"])
        .build();
    let (server, media) = (server.clone(), media.clone());
    glib::spawn_future_local(clone!(
        #[weak]
        picture,
        async move {
            picture.set_paintable(server.picture(&media).await.as_ref());
        }
    ));
    picture.upcast()
}
