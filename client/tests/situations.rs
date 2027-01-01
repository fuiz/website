//! What comes of messages in situations that a whole game seldom gets into.

use fuiz_client::{Happened, Host, HostUpdate, Ignored, Player, PlayerUpdate, Podium, Side, view::Answer};
use serde_json::{Value as Json, json};

fn screen(view: Option<impl serde::Serialize>) -> Json {
    serde_json::to_value(view).unwrap()
}

/// Whether everything in `part` is in `whole` too.
fn has(whole: &Json, part: &Json) -> bool {
    match (whole, part) {
        (Json::Object(whole), Json::Object(part)) => part
            .iter()
            .all(|(key, value)| whole.get(key).is_some_and(|own| has(own, value))),
        _ => whole == part,
    }
}

#[track_caller]
fn shows(view: Option<impl serde::Serialize>, part: &Json) {
    let screen = screen(view);
    assert!(has(&screen, part), "{part} is not in {screen}");
}

/// A message with everything in it that is left out here, as only some of it matters to a test.
fn whole(message: &Json) -> String {
    fn fill(some: &mut Json, rest: &Json) {
        if let (Json::Object(some), Json::Object(rest)) = (some, rest) {
            for (name, value) in rest {
                fill(some.entry(name).or_insert_with(|| value.clone()), value);
            }
        }
    }
    let rest = json!({
        "MultipleChoice": { "answers": [], "results": [], "answer_mode": "SingleAnswer" },
        "TypeAnswer": { "answers": [], "results": [], "accept_answers": false, "case_sensitive": false },
        "Order": { "answers": [], "axis_labels": {}, "shown": [], "results": [0, 0] },
        "Slider": { "range": { "min": 0, "max": 9, "step": 1 }, "correct": 0, "tolerance": 0,
            "results": { "distribution": [], "correct_count": 0, "total_count": 0 } },
        "Scale": { "points": [], "labels": {}, "style": "Agreement", "results": { "counts": [], "total_count": 0 } },
        "Poll": { "answers": [], "results": { "counts": [], "total_count": 0 } },
        "Brainstorm": { "ideas": [], "max_ideas": 3, "max_idea_length": 9, "max_votes": 1,
            "results": { "ideas": [], "voter_count": 0, "contributor_count": 0 } },
        "InfoSlide": { "index": 0, "count": 5, "title": "", "body": "" },
        "Game": { "number": 1, "graded": true, "verdict": "Correct" },
    });
    let mut message = message.clone();
    if let Some((kind, parts)) = message.as_object_mut().and_then(|kinds| kinds.iter_mut().next())
        && let Some((part, content)) = parts.as_object_mut().and_then(|parts| parts.iter_mut().next())
        && content.is_object()
        && (kind != "Game" || part == "RecapEntry")
    {
        fill(content, &json!({ "question": "?", "media": null }));
        fill(content, &rest[kind]);
    }
    message.to_string()
}

fn host(messages: &[Json]) -> Host {
    let mut host = Host::new();
    for message in messages {
        host.receive(&whole(message));
    }
    host
}

fn player(messages: &[Json]) -> Player {
    let mut player = Player::new("12345", None);
    tell(&mut player, messages, 0.0);
    player
}

fn tell(player: &mut Player, messages: &[Json], now: f64) -> PlayerUpdate {
    let mut last = PlayerUpdate::default();
    for message in messages {
        last = player.receive(&whole(message), now);
    }
    last
}

fn picture() -> Json {
    json!({ "Image": { "Corkboard": { "id": "a", "alt": "" } } })
}

fn question(kind: &str, index: usize) -> Json {
    json!({ kind: { "QuestionAnnouncement":
        { "index": index, "count": 5, "question": "Which one?", "media": picture(), "duration": null } } })
}

/// The slide of a kind with its answers open, as told to someone who has just connected.
fn open(kind: &str, index: usize, more: &Json) -> Json {
    let mut content = json!({ "index": index, "count": 5, "question": "Which one?", "media": null, "duration": 5000 });
    content
        .as_object_mut()
        .unwrap()
        .extend(more.as_object().unwrap().clone());
    json!({ kind: { "AnswersAnnouncement": content } })
}

mod hosts {
    use super::*;

    #[test]
    fn one_who_connects_in_the_middle_of_a_slide_is_told_all_of_it() {
        let polled = open("Poll", 4, &json!({ "answers": [{ "Text": "A" }], "answered_count": 7 }));
        shows(
            host(&[polled]).view(),
            &json!({ "kind": "Slide", "index": 4, "count": 5, "slide": { "phase": "Open",
                "asked": { "question": "Which one?" }, "answered_count": 7, "task": { "kind": "Poll" } } }),
        );
        let ideas = json!({ "Brainstorm": { "IdeasAnnouncement":
            { "index": 4, "count": 5, "question": "?", "ideas": ["Zoo"], "max_ideas": 3, "max_idea_length": 9 } } });
        shows(
            host(&[ideas]).view(),
            &json!({ "index": 4, "slide": { "task": { "kind": "Ideas", "ideas": ["Zoo"] } } }),
        );
    }

    #[test]
    fn the_slide_before_leaves_nothing_behind() {
        let next = open("Poll", 4, &json!({ "answers": [], "media": null }));
        let host = host(&[question("Poll", 3), next]);
        shows(
            host.view(),
            &json!({ "index": 4, "slide": { "asked": { "media": null } } }),
        );
    }

    #[test]
    fn an_update_keeps_the_question_and_its_picture() {
        let update = json!({ "Poll": { "AnswersAnnouncement": { "duration": null, "answers": [] } } });
        shows(
            host(&[question("Poll", 2), update]).view(),
            &json!({ "index": 2, "count": 5, "slide":
                { "asked": { "question": "Which one?", "media": picture() }, "answered_count": 0 } }),
        );
    }

    #[test]
    fn answers_are_counted_on_every_kind() {
        let answered = |kind: &str| json!({ kind: { "AnswersCount": 3 } });
        let order = open("Order", 1, &json!({ "answers": ["a"], "axis_labels": {} }));
        shows(
            host(&[order.clone(), answered("Order")]).view(),
            &json!({ "index": 1, "slide": { "answered_count": 3, "task": { "kind": "Order" } } }),
        );
        let typed = json!({ "TypeAnswer": { "QuestionAnnouncement":
            { "index": 1, "count": 2, "question": "?", "accept_answers": true } } });
        shows(
            host(&[typed, answered("TypeAnswer")]).view(),
            &json!({ "slide": { "answered_count": 3, "task": { "kind": "TypeAnswer" } } }),
        );
        // This one is about a slide that has made way for another.
        let other = host(&[order, answered("Poll")]);
        assert_eq!(screen(other.view())["slide"]["answered_count"], 0);
    }

    #[test]
    fn a_code_that_went_to_another_game_is_noticed() {
        let mut someone = Host::new();
        let mut not_ours = |message: Json| someone.receive(&whole(&message)).not_ours;
        assert!(not_ours(json!({ "Game": "NameChoose" })));
        assert!(not_ours(json!({ "Game": { "CannotJoin": "Locked" } })));
        assert!(not_ours(json!({ "Game": { "NameAssign": "Swift Fox" } })));
        assert!(!not_ours(json!({ "Game": { "WaitingScreen": [] } })));
        assert!(!not_ours(json!({ "Game": { "PlayerJoined": "NameChoose" } })));
        assert!(!not_ours(json!({ "Poll": { "AnswersCount": 1 } })));
    }

    #[test]
    fn someone_who_drops_out_and_back_in_is_listed_once() {
        let joined = |name: &str| json!({ "Game": { "PlayerJoined": name } });
        let left = |name: &str| json!({ "Game": { "PlayerLeft": name } });
        let host = host(&[joined("Mia"), joined("Ben"), joined("Mia"), left("Zoe")]);
        shows(host.view(), &json!({ "kind": "Lobby", "names": ["Ben", "Mia"] }));
    }

    #[test]
    fn next_is_pressed_once_a_screen() {
        let mut host = host(&[json!({ "Game": { "WaitingScreen": [] } })]);
        let too_early = HostUpdate {
            ignored: Some(Ignored::OutOfPlace),
            ..HostUpdate::default()
        };
        assert_eq!(host.next(), too_early, "nobody is there yet");
        host.receive(r#"{"Game":{"PlayerJoined":"Mia"}}"#);
        let next = host.next();
        assert_eq!(next.send.unwrap(), r#"{"Host":{"Next":"Lobby"}}"#);
        assert_eq!((next.can_advance, next.tell), (Some(false), vec![Happened::Asked]));
        assert_eq!(host.next().send, None);

        // The server still calls this the lobby.
        let teams = host.receive(r#"{"Game":{"TeamDisplay":["Quick Foxes"]}}"#);
        assert_eq!((teams.team_mode, teams.teams_formed), (Some(true), true));
        assert_eq!(teams.can_advance, Some(true));

        host.receive(&whole(&question("Poll", 2)));
        assert_eq!(
            host.next().send.unwrap(),
            r#"{"Host":{"Next":{"Slide":{"Poll":{"index":2,"phase":"Question"}}}}}"#
        );
        assert_eq!(host.reconnect().can_advance, Some(true), "it may not have come through");
    }

    #[test]
    fn answers_that_come_in_late_are_not_taken_for_the_next_slides() {
        let results = |index: usize| {
            json!({ "Poll": { "AnswersResults":
                { "index": index, "count": 5, "answers": [], "results": { "counts": [] } } } })
        };
        let reply = r#"{"Game":{"PlayerResponses":[{"name":"Mia","answer":"A"}]}}"#;
        let mut host = host(&[results(1)]);
        host.request_responses();
        assert_eq!(host.receive(reply).responses.unwrap().index, Some(1));
        host.receive(&whole(&results(2)));
        assert_eq!(host.receive(reply).responses.unwrap().index, None);
    }

    #[test]
    fn the_connection_hears_of_everything_and_when_it_can_go() {
        let over = |text: &str| match Host::new().receive(text).tell[..] {
            [
                Happened::Heard {
                    over, settled: true, ..
                },
            ] => over,
            ref other => panic!("{other:?}"),
        };
        assert!(!over(r#"{"Game":{"WaitingScreen":[]}}"#));
        assert!(!over(r#"{"Game":"Fireworks"}"#), "only newer");
        assert!(over(&end(&json!({})).to_string()));
        assert!(over(r#"{"Game":"NameChoose"}"#), "someone else's");
        assert_eq!(Host::new().end().tell, [Happened::Asked]);
    }

    fn end(options: &Json) -> Json {
        let mut all = json!({ "random_names": null, "show_answers": false, "no_leaderboard": false, "teams": null });
        all.as_object_mut()
            .unwrap()
            .extend(options.as_object().unwrap().clone());
        json!({ "Game": { "Summary": { "Host": { "stats": [], "player_count": 4, "team_mapping": [], "config": {},
            "options": all, "results": [["a", [5]], ["b", [2, 3]], ["z", [5]], ["c", []]] } } } })
    }

    #[test]
    fn the_podium_comes_up_where_the_last_scores_did_not() {
        let scores = |index: usize| {
            json!({ "Game": { "Leaderboard": { "index": index, "count": 5,
                "leaderboard": { "current": [["z", 5], ["b", 5]], "prior": [] } } } })
        };
        let podium = |messages: &[Json], options: Json| {
            let mut host = host(messages);
            let podium = host.receive(&end(&options).to_string()).podium;
            podium.map(|podium| {
                podium
                    .standings
                    .into_iter()
                    .map(|standing| standing.name)
                    .collect::<Vec<_>>()
            })
        };
        let after = [scores(1), question("Poll", 2)];
        // Ties keep the order last shown, with whoever wasn't there after.
        assert_eq!(podium(&after, json!({})).unwrap(), ["z", "b", "a", "c"]);
        assert_eq!(podium(&after, json!({ "no_leaderboard": true })), None);
        assert!(podium(&[scores(1)], json!({})).is_some(), "ended early");
        assert_eq!(podium(&[scores(4)], json!({})), None, "that was the podium");
        assert_eq!(podium(&[], json!({})), None, "it has been and gone");
    }
}

mod answers {
    use super::*;

    const CHOICES: &str = "MultipleChoice";

    fn choices(index: usize) -> Json {
        open(
            CHOICES,
            index,
            &json!({ "answers": [{ "Visible": { "Text": "A" } }, "Hidden"] }),
        )
    }

    /// The results as told to someone who has just connected.
    fn results(kind: &str, index: usize, more: &Json) -> Json {
        let mut message = open(kind, index, more);
        let content = message[kind]["AnswersAnnouncement"].take();
        json!({ kind: { "AnswersResults": content } })
    }

    /// Someone who answered, and what was kept of that.
    fn answered() -> (Player, String) {
        let mut player = player(&[choices(2)]);
        assert!(player.owes_answer());
        let update = player.answer(Answer::Picks(vec![0, 1, 0]), 1000.0);
        assert_eq!(update.send.unwrap(), r#"{"Player":{"IndexArrayAnswer":[0,1]}}"#);
        assert!(player.has_answered() && !player.owes_answer());
        (player, update.keep_answer.unwrap())
    }

    /// The answer on screen after a restart, on being told `message`.
    fn after_restart(code: &str, message: &Json, now: f64) -> Json {
        let mut player = Player::new(code, Some(&answered().1));
        player.receive(&whole(message), now);
        screen(player.view())["slide"]["outcome"].take()
    }

    #[test]
    fn come_back_after_a_restart() {
        let message = results(CHOICES, 2, &json!({ "answers": [], "results": [] }));
        let outcome = after_restart("12345", &message, 2000.0);
        assert_eq!(outcome["given"], json!([0, 1]));
        assert!(after_restart("54321", &message, 2000.0)["given"].is_null());
        assert!(after_restart("12345", &message, 9e9)["given"].is_null());
    }

    #[test]
    fn stay_off_other_questions() {
        for message in [
            results(CHOICES, 3, &json!({ "answers": [], "results": [] })),
            results("Poll", 2, &json!({ "answers": [], "results": { "counts": [] } })),
            question(CHOICES, 2),
        ] {
            assert!(after_restart("12345", &message, 2000.0)["given"].is_null());
        }
    }

    #[test]
    fn go_out_again_when_they_may_have_been_lost() {
        let back = |dropped: f64| {
            let (mut player, _) = answered();
            player.doubt_answer(dropped);
            player.reconnect();
            let update = tell(&mut player, &[choices(2)], dropped + 1000.0);
            assert!(player.has_answered());
            update.send
        };
        assert_eq!(back(3000.0).unwrap(), r#"{"Player":{"IndexArrayAnswer":[0,1]}}"#);
        assert_eq!(back(30_000.0), None, "it had arrived long before");
    }

    #[test]
    fn given_without_a_connection_wait_for_the_question_to_be_asked_again() {
        let away = || {
            let mut player = player(&[choices(2)]);
            player.reconnect();
            let update = player.answer(Answer::Pick(0), 1000.0);
            assert_eq!((update.send, update.keep_answer), (None, None));
            player
        };
        let mut player = away();
        let update = tell(&mut player, &[choices(2)], 2000.0);
        assert_eq!(update.send.unwrap(), r#"{"Player":{"IndexAnswer":0}}"#);
        assert!(player.has_answered());

        let mut player = away();
        let update = tell(&mut player, &[choices(3)], 2000.0);
        assert_eq!(update.send, None);
        assert!(player.owes_answer(), "that is another question");
    }

    #[test]
    fn of_the_wrong_sort_go_nowhere() {
        let mut player = player(&[choices(2)]);
        let nothing = PlayerUpdate {
            ignored: Some(Ignored::OutOfPlace),
            ..PlayerUpdate::default()
        };
        assert_eq!(player.answer(Answer::Text("A".into()), 0.0), nothing);
        assert!(player.owes_answer());
    }

    /// The answer still on screen once the results are in.
    fn counted(kind: &str, asked: &Json, answer: Answer, told: &Json) -> Json {
        let mut player = player(&[open(kind, 2, asked)]);
        player.answer(answer, 0.0);
        assert!(player.has_answered(), "{kind}");
        tell(&mut player, &[json!({ kind: { "AnswersResults": told } })], 0.0);
        screen(player.view())["slide"]["outcome"]["given"].take()
    }

    #[test]
    fn that_the_results_leave_out_came_too_late() {
        use Answer::{Number, Pick, Picks};
        let texts = |texts: [&str; 2]| Answer::Texts(texts.map(String::from).to_vec());
        let none = Json::Null;

        let asked = json!({ "answers": ["Hidden", "Hidden"] });
        let told = |a: usize, b: usize| json!({ "answers": [], "results": [{ "count": a, "correct": true }, { "count": b, "correct": false }] });
        assert_eq!(counted(CHOICES, &asked, Pick(0), &told(0, 4)), none);
        assert_eq!(counted(CHOICES, &asked, Pick(0), &told(1, 4)), json!([0]));
        assert_eq!(counted(CHOICES, &asked, Picks(vec![0, 1]), &told(3, 0)), none);

        let asked = json!({ "answers": [{ "Text": "A" }, { "Text": "B" }] });
        let told = |counts: [usize; 2]| json!({ "answers": [], "results": { "counts": counts } });
        assert_eq!(counted("Poll", &asked, Pick(1), &told([2, 0])), none);
        assert_eq!(counted("Poll", &asked, Pick(1), &told([0, 1])), 1);

        let asked = json!({ "points": [1, 2, 3] });
        let told = |counts: [usize; 3]| json!({ "points": [1, 2, 3], "results": { "counts": counts } });
        assert_eq!(counted("Scale", &asked, Number(3.0), &told([5, 0, 0])), none);
        assert_eq!(counted("Scale", &asked, Number(3.0), &told([0, 0, 1])), 3.0);

        // The server rounds to the nearest step.
        let range = json!({ "min": 0, "max": 1, "step": 0.1 });
        let asked = json!({ "range": range });
        let told = |value: f64| {
            json!({ "range": range, "correct": 0.5, "tolerance": 0,
                "results": { "distribution": [{ "value": value, "count": 1 }] } })
        };
        assert_eq!(counted("Slider", &asked, Number(0.1 + 0.2), &told(0.4)), none);
        assert_eq!(counted("Slider", &asked, Number(0.1 + 0.2), &told(0.3)), 0.1 + 0.2);

        let asked = json!({ "answers": ["b", "a"], "axis_labels": {} });
        let told = |results: [usize; 2]| json!({ "answers": ["a", "b"], "results": results });
        assert_eq!(counted("Order", &asked, texts(["a", "b"]), &told([0, 3])), none);
        assert_eq!(counted("Order", &asked, texts(["b", "a"]), &told([3, 0])), none);
        assert_eq!(
            counted("Order", &asked, texts(["b", "a"]), &told([0, 1])),
            json!(["b", "a"])
        );
    }

    #[test]
    fn votes_for_an_idea_without_any_came_too_late() {
        let vote = |zoo: usize| {
            let ballot = json!({ "Brainstorm": { "VotingAnnouncement":
                { "index": 2, "count": 5, "question": "?", "ideas": ["Zoo", "Sea", "Zoo"], "max_votes": 1 } } });
            let told = json!({ "Brainstorm": { "AnswersResults": { "results": { "ideas":
                [{ "text": "Sea", "votes": 2 }, { "text": "Zoo", "votes": zoo }, { "text": "Zoo", "votes": 0 }] } } } });
            let mut player = player(&[ballot]);
            player.answer(Answer::Picks(vec![0]), 0.0);
            tell(&mut player, &[told], 0.0);
            screen(player.view())["slide"]["outcome"]["votes"].take()
        };
        assert_eq!(vote(0), Json::Null);
        assert_eq!(vote(1), json!(["Zoo"]));
    }

    #[test]
    fn show_the_order_that_was_up_before_the_results() {
        let sort = open(
            "Order",
            2,
            &json!({ "answers": ["B", "A", "A"], "axis_labels": { "from": "low" } }),
        );
        let told = json!({ "Order": { "AnswersResults": { "answers": ["A", "A", "B"], "results": [1, 0] } } });
        shows(
            player(&[sort, told]).view(),
            &json!({ "slide": { "outcome": { "shown": ["B", "A", "A"], "axis_labels": { "from": "low" } } } }),
        );
    }
}

#[test]
fn the_version_of_the_server_is_only_told_of_if_it_does_not_fit() {
    let version = |version: &str| json!({ "Game": { "Version": version } });
    let outdated = |side| vec![Happened::Outdated { side }];
    for (says, tells) in [
        (env!("CARGO_PKG_VERSION"), vec![]),
        ("999.0.0", outdated(Side::App)),
        ("no idea", vec![]),
    ] {
        let message = whole(&version(says));
        assert_eq!(Player::new("1", None).receive(&message, 0.0).tell, tells);
        assert_eq!(Host::new().receive(&message).tell, tells);
    }
}

mod players {
    use super::*;

    #[test]
    fn know_when_to_expect_something_new() {
        let due = |message: Json| match Player::new("1", None).receive(&whole(&message), 0.0).tell[..] {
            [Happened::Heard { due, .. }] => due,
            ref other => panic!("{other:?}"),
        };
        assert_eq!(due(open("Poll", 0, &json!({}))), Some(5000));
        assert_eq!(
            due(json!({ "InfoSlide": { "ContentAnnouncement": { "duration": 3000 } } })),
            Some(3000)
        );
        // Up to the host, over already, or no slide at all
        assert_eq!(due(open("Poll", 0, &json!({ "duration": null }))), None);
        assert_eq!(due(open("Slider", 0, &json!({ "duration": 0 }))), None);
        assert_eq!(due(json!({ "Poll": { "AnswersCount": 3 } })), None);
        assert_eq!(due(json!({ "Game": "NameChoose" })), None);
    }

    #[test]
    fn wait_for_the_podium_when_the_big_screen_has_one() {
        let end = |score: Json, worth: usize| {
            json!({ "Game": { "Summary": { "Player": { "score": score, "points": [0],
                "config": { "slides": [{ "Poll": { "points_awarded": worth } }] } } } } })
        };
        let scores = |index: usize| json!({ "Game": { "Score": { "index": index, "count": 5, "score": null } } });
        let podium = |before: &[Json], end: Json| tell(&mut player(before), &[end], 0.0).podium.unwrap();
        let second = json!({ "points": 400, "position": 1 });

        assert_eq!(
            podium(&[question("Poll", 2)], end(second.clone(), 1000)),
            Podium::Starts
        );
        assert_eq!(podium(&[scores(1)], end(second.clone(), 1000)), Podium::Starts);
        // The last scores were the podium
        assert_eq!(podium(&[scores(4)], end(second.clone(), 1000)), Podium::None);
        // There is none for nothing
        let nothing = json!({ "points": 0, "position": 0 });
        assert_eq!(podium(&[question("Poll", 2)], end(nothing, 1000)), Podium::None);
        assert_eq!(podium(&[question("Poll", 2)], end(Json::Null, 1000)), Podium::None);
        let last = json!({ "points": 0, "position": 1 });
        assert_eq!(podium(&[question("Poll", 2)], end(last, 0)), Podium::None);
        // It may still be on
        assert_eq!(podium(&[], end(second, 1000)), Podium::MayBeOn);
    }

    #[test]
    fn get_a_name_that_was_lost_on_the_way() {
        let choose = json!({ "Game": "NameChoose" });
        let mut player = player(std::slice::from_ref(&choose));
        let request = player.choose_name("Mia").send;
        assert_eq!(request.as_deref(), Some(r#"{"Unassigned":{"NameRequest":"Mia"}}"#));

        player.reconnect();
        assert_eq!(tell(&mut player, std::slice::from_ref(&choose), 0.0).send, request);
        // Twice is no accident.
        player.reconnect();
        assert_eq!(tell(&mut player, &[choose], 0.0).send, None);
        shows(
            player.view(),
            &json!({ "kind": "NameChoose", "sending": false, "error": "Lost" }),
        );
    }

    #[test]
    fn pick_teammates() {
        let picker = json!({ "Game": { "TeammatePicker": { "max_selection": 2, "selected": ["Ben"] } } });
        let selected = |name: &str| json!({ "Game": { "TeammateSelected": { "name": name } } });
        let nobody = json!({ "Game": { "TeammateSuggestions": { "suggestions": [] } } });
        let dropped = json!({ "Game": { "TeammateDeselected": { "name": "Ben" } } });
        let mut player = player(&[picker, selected("Zoe"), selected("Zoe"), nobody]);
        let chosen = |names: Json, not_found: bool| json!({ "kind": "TeammatePicker", "selected": names, "not_found": not_found });
        shows(player.view(), &chosen(json!(["Ben", "Zoe"]), true));
        tell(&mut player, &[dropped, selected("Mia")], 0.0);
        shows(player.view(), &chosen(json!(["Zoe", "Mia"]), false));
    }

    #[test]
    fn take_no_notice_of_what_they_do_not_know() {
        let mut player = player(&[question("Poll", 2)]);
        let before = screen(player.view());
        for text in [
            "",
            "3",
            "{}",
            "nonsense",
            r#"{"Game":"Fireworks"}"#,
            r#"{"Game":{"Fireworks":3}}"#,
            r#"{"Karaoke":{"SlideAnnouncement":{}}}"#,
            r#"{"Poll":{"Fireworks":{}}}"#,
            r#"{"Poll":{"AnswersAnnouncement":{"answers":7}}}"#,
        ] {
            // Hearing anything at all still means that the connection is there.
            let heard = Happened::Heard {
                settled: true,
                due: None,
                over: false,
            };
            let nothing = PlayerUpdate {
                tell: vec![heard],
                ignored: Some(Ignored::NotUnderstood),
                ..PlayerUpdate::default()
            };
            assert_eq!(player.receive(text, 0.0), nothing, "{text}");
        }
        assert_eq!(screen(player.view()), before);
    }
}
