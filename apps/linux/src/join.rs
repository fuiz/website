//! The way into a game: its code.

use adw::prelude::*;
use fuiz_client::GameStatus;
use gtk::glib::{self, clone};

use crate::{play, screens::parts::Form, server::Server, words::say};

/// The page the app starts on.
pub fn page(pages: &adw::NavigationView) -> adw::NavigationPage {
    let server = Server::new();
    let form = Form::new(&say("play_title"), &say("game_code"), &say("join"));
    form.entry.set_input_purpose(gtk::InputPurpose::Digits);

    form.connect_sent(clone!(
        #[weak]
        pages,
        #[strong]
        form,
        move |typed| {
            let (server, form, code) = (server.clone(), form.clone(), game_code(typed));
            glib::spawn_future_local(async move {
                form.set_sending(true);
                let status = if code.is_empty() {
                    GameStatus::Over
                } else {
                    server.status(&code).await
                };
                form.set_sending(false);
                form.set_problem(&match status {
                    GameStatus::On => String::new(),
                    GameStatus::Over => say("code_not_exist"),
                    GameStatus::Unreachable => say("cannot_connect"),
                });
                if status == GameStatus::On {
                    let back = clone!(
                        #[weak]
                        pages,
                        #[weak(rename_to = problem)]
                        form.problem,
                        move |why: &str| {
                            problem.set_label(why);
                            problem.set_visible(!why.is_empty());
                            pages.pop();
                        }
                    );
                    pages.push(&play::page(server, &code, back));
                }
            });
        }
    ));

    let bars = adw::ToolbarView::builder().content(&form.root).build();
    bars.add_top_bar(&adw::HeaderBar::builder().show_title(false).build());
    let page = adw::NavigationPage::builder().title("Fuiz").child(&bars).build();
    page.connect_shown(clone!(
        #[weak(rename_to = entry)]
        form.entry,
        move |_| {
            entry.grab_focus();
        }
    ));
    page
}

/// The code in what was typed or pasted: people split it with spaces, or paste the whole link.
fn game_code(typed: &str) -> String {
    let after = typed.split("code=").nth(1).unwrap_or(typed);
    let code = after.split(['&', '#']).next().unwrap_or_default();
    code.chars().filter(|c| !c.is_whitespace()).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_the_code() {
        assert_eq!(game_code(" 123 45 "), "12345");
        assert_eq!(game_code("https://fuiz.org/en/play?code=12345&x=1"), "12345");
        assert_eq!(game_code(""), "");
    }
}
