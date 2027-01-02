//! The screens of a game, one for everything it can be at.

mod multiple_choice;
mod order;
pub mod parts;
mod pin;
mod scale;
mod slider;
pub mod teams;
mod votes;
mod written;

use adw::prelude::*;
use fuiz_client::view::{
    Answer, AnswerMode, Asked, Coming, FreeTextMode, Limits, Outcome, PlayerStanding, PlayerView, ScaleStyle,
    SlideView, Task, TextOrMedia, Verdict,
};

use crate::{
    game::{Game, Shown},
    words::{number, say, say_with},
};
use parts::{Sign, centred, paragraph, picture, question, sign, told, waiting};
use std::rc::Rc;

/// What the game is at, drawn.
pub fn draw(view: &PlayerView, shown: &Shown, game: &Rc<Game>) -> gtk::Widget {
    match view {
        PlayerView::Slide { slide, .. } => draw_slide(slide, shown, game),
        PlayerView::Score { score, standing, .. } => draw_score(*score, standing.as_ref()),
        PlayerView::Summary { score, .. } => draw_score(score.as_ref().map_or(0, |score| score.points), score.as_ref()),
        PlayerView::Waiting { .. } => centred(&[sign(Sign::Waiting, &say("waiting_host"))]),
        PlayerView::FindTeam { team } => teams::team(team, &shown.teammates),
        // These never get here
        PlayerView::NameChoose { .. } | PlayerView::TeammatePicker { .. } | PlayerView::Error { .. } => centred(&[]),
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
        SlideView::Open { asked, task, .. } => match answer_to(task, asked, shown, game) {
            Some(own) => waiting(&own),
            None => ask(asked, task, shown, game),
        },
        SlideView::Results {
            asked,
            verdict,
            outcome,
            explanation,
        } => {
            let own = answer_in(outcome, asked, *verdict, shown, game);
            let right = right_in(outcome, asked, *verdict, shown, game);
            told(*verdict, own.as_ref(), right.as_ref(), explanation.as_deref(), shown)
        }
    }
}

/// A question, to be answered now.
fn ask(asked: &Asked, task: &Task, shown: &Shown, game: &Rc<Game>) -> gtk::Widget {
    match task {
        Task::MultipleChoice {
            choices, answer_mode, ..
        } => multiple_choice::ask(asked, choices, *answer_mode, shown, game),
        Task::Poll { choices, .. } => {
            let choices: Vec<_> = choices.iter().cloned().map(Some).collect();
            multiple_choice::ask(asked, &choices, AnswerMode::SingleAnswer, shown, game)
        }
        Task::TypeAnswer { .. } => {
            let wanted = written::Wanted {
                field: &say("answer_text"),
                most: 1,
                longest: Limits::default().answer_text.max_length as u32,
                hint: None,
                answer: |texts| written::to_match(&texts),
            };
            written::ask(asked, &wanted, shown, game)
        }
        Task::FreeText {
            mode,
            max_entries,
            max_entry_length,
            ..
        } => {
            let wanted = written::Wanted {
                field: &say(match mode {
                    FreeTextMode::WordCloud => "one_word",
                    FreeTextMode::OpenEnded => "your_answer",
                }),
                most: *max_entries,
                longest: *max_entry_length,
                hint: None,
                answer: Answer::Texts,
            };
            written::ask(asked, &wanted, shown, game)
        }
        Task::Ideas {
            max_ideas,
            max_idea_length,
            ..
        } => {
            let wanted = written::Wanted {
                field: &say("your_idea"),
                most: *max_ideas,
                longest: *max_idea_length,
                hint: Some(say_with("brainstorm_idea_hint", &[("count", &max_ideas.to_string())])),
                answer: Answer::Texts,
            };
            written::ask(asked, &wanted, shown, game)
        }
        Task::Votes { ideas, max_votes, .. } => votes::ask(asked, ideas, *max_votes, shown, game),
        Task::Order { items, axis_labels, .. } => order::ask(asked, items, axis_labels, shown, game),
        Task::Slider { range, unit, .. } => slider::ask(asked, *range, unit.as_deref(), shown, game),
        Task::Scale {
            points, labels, style, ..
        } => scale::ask(asked, points, labels, *style, shown, game),
        Task::Pin { .. } => pin::ask(asked, game),
    }
}

/// What the player has answered so far, if anything.
fn answer_to(task: &Task, asked: &Asked, shown: &Shown, game: &Game) -> Option<gtk::Widget> {
    Some(match task {
        Task::MultipleChoice { choices, given, .. } => {
            let choice = |pick: u32| choices.get(pick as usize).and_then(Option::as_ref);
            let own = given.as_ref()?.iter().map(|&pick| (pick as usize, choice(pick)));
            let own = own.map(|(place, choice)| (place, choice.filter(|_| shown.show_answers)));
            multiple_choice::tiles(own, shown, game)
        }
        Task::Poll { choices, given } => {
            let place = (*given)? as usize;
            let choice = choices.get(place).filter(|_| shown.show_answers);
            multiple_choice::tiles([(place, choice)].into_iter(), shown, game)
        }
        Task::TypeAnswer { given } => question(given.as_ref()?),
        Task::FreeText { given, .. } | Task::Ideas { given, .. } => question(&given.as_ref()?.join("\n")),
        Task::Votes { ideas, given, .. } => {
            let own = given.as_ref()?.iter().filter_map(|&pick| ideas.get(pick as usize));
            question(&own.map(String::as_str).collect::<Vec<_>>().join("\n"))
        }
        Task::Order { items, given, .. } => order::listed(given.as_ref()?, items, shown),
        Task::Slider { range, unit, given } => question(&slider::describe((*given)?, *range, unit.as_deref())),
        Task::Scale {
            points,
            labels,
            style,
            given,
        } => scale::given((*given)? as i64, points, labels, *style),
        Task::Pin { given } => pin::shown(asked, Some((*given)?), None, game),
    })
}

/// The same once the question is over.
fn answer_in(outcome: &Outcome, asked: &Asked, verdict: Verdict, shown: &Shown, game: &Game) -> Option<gtk::Widget> {
    Some(match outcome {
        Outcome::MultipleChoice { choices, given, .. } => {
            let choice = |pick: u32| choices.get(pick as usize).map(|choice| &choice.content);
            let own = given.as_ref()?.iter().map(|&pick| (pick as usize, choice(pick)));
            multiple_choice::tiles(own, shown, game)
        }
        Outcome::Poll { choices, given, .. } => {
            let place = (*given)? as usize;
            multiple_choice::tiles([(place, choices.get(place))].into_iter(), shown, game)
        }
        Outcome::TypeAnswer { given, .. } => question(given.as_ref()?),
        Outcome::FreeText { given, .. } => question(&given.as_ref()?.join("\n")),
        Outcome::Brainstorm { ideas, votes, .. } => question(&votes.as_ref().or(ideas.as_ref())?.join("\n")),
        Outcome::Order {
            shown: sorted_from,
            given,
            ..
        } => order::listed(given.as_ref()?, sorted_from, shown),
        Outcome::Slider { range, unit, given, .. } => question(&slider::describe((*given)?, *range, unit.as_deref())),
        Outcome::Scale {
            points,
            labels,
            style,
            given,
            ..
        } => scale::given((*given)? as i64, points, labels, *style),
        // One that missed is shown on the same picture as where it should have been
        Outcome::Pin {
            correct_area, given, ..
        } => {
            let target = correct_area.as_ref().filter(|_| verdict != Verdict::Correct);
            pin::shown(asked, Some((*given)?), target, game)
        }
    })
}

/// What would have been right, if the player doesn't know that by now.
fn right_in(outcome: &Outcome, asked: &Asked, verdict: Verdict, shown: &Shown, game: &Game) -> Option<gtk::Widget> {
    let was_right = verdict == Verdict::Correct;
    Some(match outcome {
        // It was close enough to count, but perhaps not right on the spot
        Outcome::Slider {
            range,
            unit,
            correct,
            tolerance,
            given,
            ..
        } if !was_right || *given != Some(*correct) => {
            question(&slider::describe_right(*correct, *tolerance, *range, unit.as_deref()))
        }
        _ if was_right => return None,
        Outcome::MultipleChoice { choices, .. } => {
            let right = choices.iter().enumerate().filter(|(_, choice)| choice.correct);
            let right = right.map(|(place, choice)| (place, Some::<&TextOrMedia>(&choice.content)));
            multiple_choice::tiles(right, shown, game)
        }
        Outcome::TypeAnswer { answers, .. } => question(&answers.join("\n")),
        Outcome::Order {
            items,
            shown: sorted_from,
            ..
        } => order::listed(items, sorted_from, shown),
        Outcome::Pin {
            correct_area: Some(target),
            given: None,
            ..
        } => pin::shown(asked, None, Some(target), game),
        _ => return None,
    })
}

/// What sort of question is coming, and what it can bring.
fn announce(coming: Coming, points: u64, shown: &Shown) -> gtk::Widget {
    let (sort, art) = match coming {
        Coming::MultipleChoice { .. } => ("multiple_choice", None),
        Coming::TypeAnswer => ("short_answer", Some("short-answer")),
        Coming::Order => ("puzzle", Some("ranking")),
        Coming::Slider => ("slider", Some("slider")),
        Coming::Scale { style: ScaleStyle::Nps } => ("nps_scale", Some("nps")),
        Coming::Scale { .. } => ("scale", Some("scale")),
        Coming::Poll => ("poll", Some("poll")),
        Coming::Pin { scored: true } => ("pin_answer", Some("pin-answer")),
        Coming::Pin { scored: false } => ("drop_pin", Some("drop-pin")),
        Coming::FreeText { mode } => match mode {
            FreeTextMode::WordCloud => ("word_cloud", Some("word-cloud")),
            FreeTextMode::OpenEnded => ("open_ended", Some("open-ended")),
        },
        Coming::Brainstorm => ("brainstorm", Some("brainstorm")),
    };
    let more = match coming {
        Coming::MultipleChoice { answer_mode } => Some(match answer_mode {
            AnswerMode::SingleAnswer => "single_answer",
            AnswerMode::MultipleAnswers => "multiple_answers",
        }),
        Coming::TypeAnswer | Coming::Order | Coming::Slider | Coming::Pin { scored: true } => None,
        _ => Some("collect_opinions"),
    };
    let mut parts = vec![match art {
        None => multiple_choice::symbols(shown),
        Some(art) => gtk::Image::builder()
            .icon_name(format!("fuiz-slide-{art}-symbolic"))
            .pixel_size(144)
            .css_classes(["sort"])
            .build()
            .upcast(),
    }];
    parts.push(question(&say(sort)));
    parts.extend(more.map(|more| paragraph(&say(more))));
    // Nobody expects points where there is no right answer
    if points > 0 {
        parts.push(paragraph(&points_earned(points)));
    } else if more != Some("collect_opinions") {
        parts.push(paragraph(&say("points_none")));
    }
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
