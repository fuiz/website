//! The page of a game someone plays along in.

use std::{cell::RefCell, rc::Rc, time::Duration};

use adw::prelude::*;
use fuiz_client::{
    Condition,
    view::{NameError, NameProblem, PlayerView, Problem, SlideView},
};
use gtk::glib::{self, clone};

use crate::{
    game::{Game, Shown},
    screens::{
        self,
        parts::Form,
        teams::{Picked, Picker},
    },
    server::Server,
    words::{number, say},
};

/// How long a screen takes to fade into the next, in milliseconds.
const FADE_MS: u32 = 200;

/// What of the page changes as the game goes on.
#[derive(Clone)]
struct Parts {
    title: adw::WindowTitle,
    points: gtk::Label,
    banner: adw::Banner,
    screens: gtk::Stack,
    name: Form,
    teammates: Picker,
    drawn: Rc<RefCell<Drawn>>,
}

/// Names the screen that is up, and how it was drawn.
#[derive(Clone, Default, PartialEq)]
struct Drawn {
    screen: String,
    answered: bool,
    show_answers: bool,
    symbols: Option<String>,
}

/// Goes into the game with this code. `back` takes the player out of it again, and says why.
pub fn page(server: Server, code: &str, back: impl Fn(&str) + 'static) -> adw::NavigationPage {
    let parts = Parts {
        title: adw::WindowTitle::new("Fuiz", ""),
        points: gtk::Label::builder().css_classes(["points", "numeric"]).build(),
        banner: adw::Banner::new(&say("reconnecting")),
        screens: gtk::Stack::builder()
            .transition_type(gtk::StackTransitionType::Crossfade)
            .vexpand(true)
            .build(),
        name: Form::new(&say("whats_your_name"), &say("nickname"), &say("lets_start")),
        teammates: Picker::new(),
        drawn: Rc::default(),
    };
    parts.screens.add_child(&adw::Spinner::new());
    parts.screens.add_child(&parts.name.root);
    parts.screens.add_child(&parts.teammates.root);

    let header = adw::HeaderBar::builder().title_widget(&parts.title).build();
    header.pack_end(&parts.points);
    let bars = adw::ToolbarView::builder().content(&parts.screens).build();
    bars.add_top_bar(&header);
    bars.add_top_bar(&parts.banner);
    let page = adw::NavigationPage::builder().title("Fuiz").child(&bars).build();

    let game = Game::join(server, code, {
        let parts = parts.clone();
        move |game, shown| match out_of_game(shown) {
            Some(why) => back(&why),
            None => parts.draw(game, shown),
        }
    });
    parts.teammates.search_in(&game);
    parts.name.connect_sent(clone!(
        #[weak]
        game,
        #[strong(rename_to = form)]
        parts.name,
        move |typed| {
            let name = typed.trim();
            if name.is_empty() {
                form.set_problem(&say("cannot_empty"));
            } else {
                game.choose_name(name);
            }
        }
    ));
    // The page is all that holds on to the game, so going back leaves it.
    let game = RefCell::new(Some(game));
    page.connect_hidden(move |_| {
        game.take();
    });
    page
}

impl Parts {
    fn draw(&self, game: &Rc<Game>, shown: &Shown) {
        let reconnecting = shown.condition == Some(Condition::Reconnecting);
        self.banner.set_revealed(reconnecting);
        // Nothing pressed meanwhile would arrive
        self.screens.set_sensitive(!reconnecting);

        let Some(view) = &shown.view else { return };
        self.title.set_title(shown.name.as_deref().unwrap_or("Fuiz"));
        let (place, points) = match view {
            PlayerView::Slide {
                index, count, score, ..
            }
            | PlayerView::Score {
                index, count, score, ..
            } => (format!("{} / {count}", index + 1), number(*score)),
            _ => Default::default(),
        };
        self.title.set_subtitle(&place);
        self.points.set_label(&points);

        // These two stay as they are while the server thinks about what was typed.
        if let PlayerView::TeammatePicker {
            max_selection,
            selected,
            suggestions,
            not_found,
        } = view
        {
            self.screens.set_visible_child(&self.teammates.root);
            let picked = Picked {
                selected,
                most: *max_selection,
                suggestions,
                not_found: *not_found,
                own_name: shown.name.as_deref().unwrap_or_default(),
            };
            self.teammates.show(&picked, game);
            return;
        }
        if let PlayerView::NameChoose { sending, error } = view {
            self.name.set_sending(*sending);
            self.screens.set_visible_child(&self.name.root);
            if !sending {
                self.name.set_problem(&error.map(name_problem).unwrap_or_default());
                self.name.entry.grab_focus();
            }
            return;
        }

        // An answered question looks different from one that isn't. Anything else that is new on
        // the same screen takes its place at once.
        let drawn = Drawn {
            screen: shown.screen.clone(),
            answered: shown.answered,
            show_answers: shown.show_answers,
            symbols: shown.symbols.clone(),
        };
        let same = self.drawn.replace(drawn.clone()) == drawn;
        // That would take away what is being typed or sorted, and there is nothing new to it
        let open = matches!(
            view,
            PlayerView::Slide {
                slide: SlideView::Open { .. },
                ..
            }
        );
        if same && open {
            return;
        }
        let kept = [&self.name.root, &self.teammates.root];
        let before = self.screens.visible_child().filter(|before| !kept.contains(&before));
        let screen = screens::draw(view, shown, game);
        // It would go to the way back otherwise, once what has it is gone
        if let Some(window) = self.screens.root() {
            window.set_focus(None::<&gtk::Widget>);
        }
        self.screens.add_child(&screen);
        self.screens.set_transition_duration(if same { 0 } else { FADE_MS });
        self.screens.set_visible_child(&screen);
        if let Some(before) = before {
            let screens = self.screens.clone();
            let gone = Duration::from_millis(u64::from(FADE_MS) + 50);
            glib::timeout_add_local_once(gone, move || screens.remove(&before));
        }
    }
}

/// Why there is no game to show, if so.
fn out_of_game(shown: &Shown) -> Option<String> {
    let key = match (&shown.condition, &shown.view) {
        (Some(Condition::Unreachable { joined: true }), _) => "connection_lost_join",
        (Some(Condition::Unreachable { joined: false }), _) => "cannot_connect",
        (Some(Condition::Over { known: true }), view) if !matches!(view, Some(PlayerView::Summary { .. })) => {
            "game_ended"
        }
        (Some(Condition::Over { known: false }), _) => "code_not_exist",
        (Some(Condition::Locked), _) => "game_locked",
        (Some(Condition::Outdated { .. }), _) => "server_outdated",
        (Some(Condition::Elsewhere), _) => "cannot_join",
        (_, Some(PlayerView::Error { problem })) => match problem {
            Problem::Kicked => "you_were_kicked",
            Problem::Ended => "game_ended",
            Problem::Full => "game_full",
            Problem::Locked => "game_locked",
            Problem::Connection | Problem::Other => "cannot_join",
        },
        _ => return None,
    };
    Some(say(key))
}

fn name_problem(problem: NameProblem) -> String {
    say(match problem {
        NameProblem::Lost => "cannot_connect",
        NameProblem::Refused { reason } => match reason {
            NameError::Used => "in_use",
            NameError::Assigned => "have_name",
            NameError::Empty => "cannot_empty",
            NameError::Sinful => "inappropriate",
            NameError::TooLong => "too_long",
            NameError::Other => "something_went_wrong",
        },
    })
}
