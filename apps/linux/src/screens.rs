//! The screens of a game, one for everything it can be at.

mod multiple_choice;
pub mod parts;

use adw::prelude::*;
use fuiz_client::view::{AnswerMode, Coming, Outcome, PlayerStanding, PlayerView, SlideView, Task};

use crate::{
    game::{Game, Shown},
    words::{number, say, say_with},
};
use parts::{Sign, centred, paragraph, picture, question, sign};
use std::rc::Rc;

/// What the game is at, drawn.
pub fn draw(view: &PlayerView, shown: &Shown, game: &Rc<Game>) -> gtk::Widget {
    match view {
        PlayerView::Slide { slide, .. } => draw_slide(slide, shown, game),
        PlayerView::Score { score, standing, .. } => draw_score(*score, standing.as_ref()),
        PlayerView::Summary { score, .. } => draw_score(score.as_ref().map_or(0, |score| score.points), score.as_ref()),
        PlayerView::Waiting { .. } => centred(&[sign(Sign::Waiting, &say("waiting_host"))]),
        // Teams come later. Whoever picks nobody is given a team.
        PlayerView::FindTeam { .. } | PlayerView::TeammatePicker { .. } => {
            centred(&[sign(Sign::Waiting, &say("waiting_host"))])
        }
        // These two never get here
        PlayerView::NameChoose { .. } | PlayerView::Error { .. } => centred(&[]),
    }
}

fn draw_slide(slide: &SlideView, shown: &Shown, game: &Rc<Game>) -> gtk::Widget {
    match slide {
        SlideView::Announced { coming, points_awarded } => announce(*coming, *points_awarded, shown),
        SlideView::Asked { question: asked, media } => {
            let mut parts = vec![question(asked)];
            parts.extend(media.as_ref().map(|media| picture(media, &game.server)));
            centred(&parts)
        }
        SlideView::Info { title, body, media } => {
            let mut parts = vec![question(title)];
            parts.extend(body.as_ref().map(|body| paragraph(body)));
            parts.extend(media.as_ref().map(|media| picture(media, &game.server)));
            centred(&parts)
        }
        SlideView::Open {
            asked,
            task:
                Task::MultipleChoice {
                    choices,
                    answer_mode,
                    given,
                },
            ..
        } => match given {
            None => multiple_choice::ask(asked, choices, *answer_mode, shown, game),
            Some(given) => multiple_choice::wait(choices, given, shown, game),
        },
        SlideView::Results {
            verdict,
            outcome: Outcome::MultipleChoice { choices, given, .. },
            explanation,
            ..
        } => multiple_choice::tell(*verdict, choices, given.as_deref(), explanation.as_deref(), shown, game),
        // The other sorts of question come later.
        SlideView::Open { asked, .. } | SlideView::Results { asked, .. } => {
            centred(&[question(&asked.question), sign(Sign::Look, &say("look_at_screen"))])
        }
    }
}

/// What sort of question is coming, and what it can bring.
fn announce(coming: Coming, points: u64, shown: &Shown) -> gtk::Widget {
    let (sort, more) = match coming {
        Coming::MultipleChoice { answer_mode } => (
            say("multiple_choice"),
            Some(say(match answer_mode {
                AnswerMode::SingleAnswer => "single_answer",
                AnswerMode::MultipleAnswers => "multiple_answers",
            })),
        ),
        Coming::TypeAnswer => (say("short_answer"), None),
        Coming::Order => (say("puzzle"), None),
        Coming::Slider => (say("slider"), None),
        Coming::Scale { .. } => (say("scale"), None),
        Coming::Poll => (say("poll"), None),
        Coming::Pin { .. } => (say("pin_answer"), None),
        Coming::FreeText { .. } => (say("open_ended"), None),
        Coming::Brainstorm => (say("brainstorm"), None),
    };
    let mut parts = Vec::new();
    if matches!(coming, Coming::MultipleChoice { .. }) {
        parts.push(multiple_choice::symbols(shown));
    }
    parts.push(question(&sort));
    parts.extend(more.map(|more| paragraph(&more)));
    let points = if points == 0 {
        say("points_none")
    } else {
        points_earned(points)
    };
    parts.push(paragraph(&points));
    centred(&parts)
}

fn points_earned(points: u64) -> String {
    say_with(
        "points_earned",
        &[("count", &points.to_string()), ("shown", &number(points))],
    )
}

/// Where the player stands.
fn draw_score(points: u64, standing: Option<&PlayerStanding>) -> gtk::Widget {
    let mut parts: Vec<gtk::Widget> = Vec::new();
    // Everyone without points shares the last place, which is nothing to show.
    if let Some(standing) = standing.filter(|_| points > 0) {
        let (place, medal) = match standing.position {
            0 => (say("first"), Some("gold")),
            1 => (say("second"), Some("silver")),
            2 => (say("third"), Some("bronze")),
            place => (format!("#{}", place + 1), None),
        };
        parts.extend(medal.map(|metal| {
            gtk::Image::builder()
                .icon_name("fuiz-medal-symbolic")
                .pixel_size(112)
                .css_classes([metal])
                .build()
                .upcast()
        }));
        parts.push(
            gtk::Label::builder()
                .label(place)
                .css_classes(["place"])
                .build()
                .upcast(),
        );
    }
    parts.push(question(&if points == 0 {
        say("no_points_yet")
    } else {
        points_earned(points)
    }));
    if let Some(PlayerStanding {
        behind: Some(behind),
        next_position: Some(next),
        ..
    }) = standing
    {
        parts.push(paragraph(&say_with(
            "points_behind_place",
            &[
                ("count", &behind.to_string()),
                ("shown", &number(*behind)),
                ("place", &(next + 1).to_string()),
            ],
        )));
    }
    centred(&parts)
}
