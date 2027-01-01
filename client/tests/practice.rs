//! A quiz gone through alone. That answers count as they do in a game is up to `games.rs`.

use fuiz_client::{
    Ignored, Practice, Quiz, QuizError, read_quiz,
    view::{Answer, Outcome, SlideView, Task},
};
use fuiz_protocol::{game::Verdict, slides::pin::Point};
use serde_json::{Value as Json, json};

fn quiz() -> Json {
    let picture = json!({ "Image": { "Base64": { "data": "data:image/png;base64,AA", "alt": "A map" } } });
    json!({ "title": "Mixed", "slides": [
        { "InfoSlide": { "title": "Read this", "body": "First", "duration": null } },
        { "MultipleChoice": { "title": "Primes?", "points_awarded": 1000, "answer_mode": "MultipleAnswers", "answers": [
            { "content": { "Text": "Two" }, "correct": true },
            { "content": { "Media": picture }, "correct": true },
            { "content": { "Text": "Four" }, "correct": false },
        ] } },
        { "TypeAnswer": { "title": "Capital?", "points_awarded": 1000, "case_sensitive": false,
            "answers": ["Paris", "Lutetia"] } },
        { "Poll": { "title": "Best?", "points_awarded": 0, "answers": [{ "Text": "A" }, { "Text": "B" }] } },
        { "Order": { "title": "Order", "points_awarded": 1000, "axis_labels": {}, "answers": ["a", "b", "c"],
            "explanation": "Abc" } },
        { "Pin": { "title": "Anywhere", "points_awarded": 0, "media": picture, "correct_area": null } },
        { "Brainstorm": { "title": "Ideas?", "points_awarded": 0 } },
    ] })
}

fn texts(texts: &[&str]) -> Answer {
    Answer::Texts(texts.iter().map(ToString::to_string).collect())
}

/// Goes through all of [`quiz`], with an answer to its second question that is up to the test.
fn go_through(practice: &mut Practice, picks: &[u32]) {
    assert!(matches!(practice.view().slide, Some(SlideView::Info { .. })));
    for answer in [
        Answer::Picks(picks.to_vec()),
        Answer::Text(" paris ".into()),
        Answer::Pick(1),
        texts(&["b", "a", "c"]),
        Answer::Point(Point { x: 0.5, y: 0.5 }),
        texts(&["a park", "a pond"]),
    ] {
        practice.next();
        assert!(!practice.view().can_go_on, "there is something to answer first");
        practice.answer(answer);
    }
}

#[test]
fn everything_comes_once_and_can_be_looked_back_at() {
    let mut practice = Practice::new(Quiz::from(&quiz()), 1);
    assert_eq!(practice.view().of, 7);
    go_through(&mut practice, &[2, 1]);

    let view = practice.view();
    assert_eq!((view.slide, view.at, view.missed), (None, 7, 2));
    let recap = &view.recap;
    let answers: Vec<_> = recap.iter().map(|entry| entry.answer.as_deref()).collect();
    assert_eq!(
        answers,
        [
            Some("A map, Four"),
            Some(" paris "),
            Some("B"),
            Some("b → a → c"),
            None,
            Some("a park, a pond")
        ]
    );
    let right: Vec<_> = recap.iter().map(|entry| entry.correct_answer.as_deref()).collect();
    assert_eq!(
        right,
        [Some("Two, A map"), Some("Paris"), None, Some("a → b → c"), None, None]
    );
    // Questions are counted, and what there is to read isn't.
    assert_eq!(
        recap.iter().map(|entry| entry.number).collect::<Vec<_>>(),
        [1, 2, 3, 4, 5, 6]
    );
    assert_eq!(recap[3].explanation.as_deref(), Some("Abc"));
    let graded: Vec<_> = recap.iter().map(|entry| entry.graded).collect();
    assert_eq!(graded, [true, true, false, true, false, false]);
}

#[test]
fn only_what_was_missed_comes_again() {
    let mut practice = Practice::new(Quiz::from(&quiz()), 1);
    go_through(&mut practice, &[0]);
    practice.retry_missed();
    assert_eq!(practice.view().of, 2);
    assert_eq!(practice.view().recap.len(), 0);
    practice.answer(Answer::Picks(vec![0, 1]));
    practice.next();
    practice.answer(texts(&["a", "b", "c"]));
    practice.next();
    assert_eq!(practice.view().missed, 0);
    practice.start_over();
    assert_eq!((practice.view().at, practice.view().of), (0, 7));
}

#[test]
fn an_answer_is_shown_with_the_right_one_and_counts_once() {
    let mut practice = Practice::new(Quiz::from(&quiz()), 1);
    practice.next();
    practice.answer(Answer::Picks(vec![0]));
    practice.answer(Answer::Picks(vec![0, 1]));
    let Some(SlideView::Results { verdict, outcome, .. }) = practice.view().slide else {
        panic!("there are no results");
    };
    assert_eq!(verdict, Verdict::Partial);
    let Outcome::MultipleChoice {
        given, answered_count, ..
    } = outcome
    else {
        panic!("they are of something else");
    };
    assert_eq!(given, Some(vec![0]));
    assert_eq!(answered_count, Some(0));
}

#[test]
fn an_answer_of_another_sort_does_nothing() {
    let mut practice = Practice::new(Quiz::from(&quiz()), 1);
    practice.next();
    let before = practice.view();
    let update = practice.answer(Answer::Number(3.0));
    assert_eq!((update.view, update.ignored), (None, Some(Ignored::OutOfPlace)));
    assert_eq!(practice.view(), before);
}

#[test]
fn an_order_is_never_right_from_the_start() {
    let quiz = json!({ "slides": [quiz()["slides"][4]] });
    for seed in 0..100 {
        let Some(SlideView::Open {
            task: Task::Order { mut items, .. },
            ..
        }) = Practice::new(Quiz::from(&quiz), seed).view().slide
        else {
            panic!("it isn't there");
        };
        assert_ne!(items, ["a", "b", "c"]);
        items.sort();
        assert_eq!(items, ["a", "b", "c"]);
    }
}

#[test]
fn what_was_never_finished_is_left_out() {
    let degenerate = json!({ "Rectangle": { "x": 0.5, "y": 0.5, "width": 0, "height": 0.2 } });
    let picture = json!({ "Image": { "Url": { "url": "https://example.com/a.png", "alt": "" } } });
    let quiz = json!({ "slides": [
        { "MultipleChoice": { "title": "", "points_awarded": 1000, "answers": [] } },
        { "TypeAnswer": { "title": "", "points_awarded": 1000, "case_sensitive": false, "answers": [" "] } },
        { "Order": { "title": "", "points_awarded": 1000, "axis_labels": {}, "answers": ["a"] } },
        { "Pin": { "title": "", "points_awarded": 1000, "media": null } },
        { "Pin": { "title": "", "points_awarded": 1000, "media": picture, "correct_area": degenerate } },
        { "Hologram": { "title": "From a newer version" } },
        { "Poll": { "title": "Last", "points_awarded": 0, "answers": [{ "Text": "A" }] } },
    ] });
    let mut practice = Practice::new(Quiz::from(&quiz), 1);
    assert_eq!(practice.view().of, 1);
    practice.answer(Answer::Pick(0));
    assert_eq!(practice.view().recap[0].index, 6);

    let empty = read_quiz(r#"{"slides":[]}"#).unwrap();
    assert_eq!(Practice::new(empty, 1).view().of, 0);
}

#[test]
fn what_is_no_quiz_is_told_from_one_that_is_newer() {
    assert_eq!(read_quiz(r#"{"title":"Cut sh"#), Err(QuizError::NotJson));
    for other in ["null", "{}", "[]", r#"{"slides":3}"#] {
        assert_eq!(read_quiz(other), Err(QuizError::NoSlides), "{other}");
    }
    let newer = read_quiz(r#"{"slides":[{"Hologram":{}},{"InfoSlide":{"title":"Hi"}}]}"#).unwrap();
    let known: Vec<_> = newer.slides.iter().map(Option::is_some).collect();
    assert_eq!(known, [false, true]);
}
