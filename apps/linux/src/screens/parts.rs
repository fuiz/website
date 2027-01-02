//! What the screens are made of.

use adw::prelude::*;
use fuiz_client::view::{Asked, Image, Media, Verdict};
use gtk::glib::{self, clone};

use crate::{
    game::{Game, Shown},
    server::Server,
    words::say,
};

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

        let column = column(18);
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
}

/// A large sign, with what it means under it.
pub fn sign(sign: Sign, text: &str) -> gtk::Widget {
    let (icon, colour) = match sign {
        Sign::Right => ("fuiz-check-symbolic", "correct"),
        Sign::Wrong => ("fuiz-close-symbolic", "incorrect"),
        Sign::TimeUp => ("fuiz-hourglass-bottom-symbolic", "neutral"),
        Sign::Waiting => ("fuiz-hourglass-top-symbolic", "waiting"),
    };
    let image = gtk::Image::builder()
        .icon_name(icon)
        .pixel_size(88)
        .halign(gtk::Align::Center)
        .css_classes(["sign", colour])
        .build();
    let column = column(16);
    column.append(&image);
    column.append(&question(text));
    column.upcast()
}

/// Some parts in the middle of the screen, which scrolls if there are too many.
pub fn centred(parts: &[gtk::Widget]) -> gtk::Widget {
    scrolling(&together(parts))
}

fn together(parts: &[gtk::Widget]) -> adw::Clamp {
    let column = column(20);
    column.set_valign(gtk::Align::Center);
    column.set_margin_top(24);
    column.set_margin_bottom(24);
    column.set_margin_start(24);
    column.set_margin_end(24);
    for part in parts {
        column.append(part);
    }
    adw::Clamp::builder().maximum_size(720).child(&column).build()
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

fn wrapped(words: &str, classes: &[&str]) -> gtk::Widget {
    let label = text(words);
    label.set_css_classes(classes);
    label.upcast()
}

/// Text that takes more lines where it has to.
pub fn text(text: &str) -> gtk::Label {
    gtk::Label::builder()
        .label(text)
        .wrap(true)
        .wrap_mode(gtk::pango::WrapMode::WordChar)
        .natural_wrap_mode(gtk::NaturalWrapMode::Word)
        .justify(gtk::Justification::Center)
        .build()
}

/// Things under each other.
pub fn column(spacing: i32) -> gtk::Box {
    gtk::Box::builder()
        .orientation(gtk::Orientation::Vertical)
        .spacing(spacing)
        .build()
}

/// Things beside each other.
pub fn row(spacing: i32) -> gtk::Box {
    gtk::Box::builder().spacing(spacing).build()
}

/// The way to send an answer. It can't be pressed until there is one.
pub fn submit_button() -> gtk::Button {
    gtk::Button::builder()
        .label(say("submit"))
        .css_classes(["suggested-action", "pill"])
        .halign(gtk::Align::Center)
        .sensitive(false)
        .build()
}

/// What stays in sight below an answer that runs past the screen, as sending is easily missed there.
pub fn dock(parts: &[gtk::Widget]) -> gtk::Widget {
    let dock = column(12);
    dock.set_margin_top(12);
    dock.set_margin_bottom(18);
    dock.set_margin_start(18);
    dock.set_margin_end(18);
    for part in parts {
        dock.append(part);
    }
    dock.upcast()
}

/// A screen with a dock.
pub fn page(content: &impl IsA<gtk::Widget>, dock: &gtk::Widget) -> gtk::Widget {
    content.set_vexpand(true);
    let page = column(0);
    page.append(content);
    page.append(dock);
    page.upcast()
}

/// What is asked, with its picture unless the game keeps that off phones.
pub fn with_picture(asked: &Asked, show: bool, game: &Game) -> Vec<gtk::Widget> {
    let media = asked.media.as_ref().filter(|_| show);
    let mut parts = vec![question(&asked.question)];
    parts.extend(media.map(|media| picture(media, &game.server)));
    parts
}

/// A question with what it is answered with, and the button to send that. The question is there even
/// in a game that keeps questions off phones, as the player has just been reading it here.
pub fn stage(
    asked: &Asked,
    show_picture: bool,
    controls: &[gtk::Widget],
    submit: &gtk::Button,
    game: &Game,
) -> gtk::Widget {
    let mut parts = with_picture(asked, show_picture, game);
    let answer = column(12);
    for control in controls {
        answer.append(control);
    }
    parts.push(adw::Clamp::builder().maximum_size(520).child(&answer).build().upcast());

    // Right below the answer, and still in sight where that runs past the screen
    let content = gtk::ScrolledWindow::builder()
        .hscrollbar_policy(gtk::PolicyType::Never)
        .propagate_natural_height(true)
        .child(&together(&parts))
        .build();
    let page = column(0);
    page.set_valign(gtk::Align::Center);
    page.append(&content);
    page.append(&dock(&[submit.clone().upcast()]));
    page.upcast()
}

/// Something with what it is above it.
pub fn titled(title: &str, what: &gtk::Widget) -> gtk::Widget {
    let column = column(8);
    column.append(&paragraph(title));
    column.append(what);
    column.upcast()
}

/// The answer is in, and the others are still at it.
pub fn waiting(own: &gtk::Widget) -> gtk::Widget {
    centred(&[
        sign(Sign::Waiting, &say("waiting_players")),
        titled(&say("your_answer"), own),
    ])
}

/// How an answer did: what it was, and what would have been right.
pub fn told(
    verdict: Verdict,
    own: Option<&gtk::Widget>,
    right: Option<&gtk::Widget>,
    explanation: Option<&str>,
    shown: &Shown,
) -> gtk::Widget {
    let (kind, text) = match verdict {
        Verdict::Correct => (Sign::Right, "thats_correct"),
        Verdict::Partial => (Sign::Wrong, "partly_correct"),
        Verdict::Incorrect => (Sign::Wrong, "try_again"),
        Verdict::Unanswered => (Sign::TimeUp, "unanswered"),
        Verdict::Recorded => (Sign::Right, "answer_recorded"),
    };
    let mut parts = vec![sign(kind, &say(text))];
    let answers = row(24);
    answers.set_homogeneous(true);
    for (title, answer) in [("your_answer", own), ("correct_answer", right)] {
        if let Some(answer) = answer {
            answers.append(&titled(&say(title), answer));
        }
    }
    parts.push(answers.upcast());
    parts.extend(explanation.map(paragraph));
    if !shown.teammates.is_empty() {
        parts.push(paragraph(&say("first_answer_counts")));
    }
    centred(&parts)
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
