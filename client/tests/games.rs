//! Whole games on the real engine, followed by a client for everyone in them.
//!
//! Every message has to be understood, everything a client sends has to be taken, and whoever
//! followed the game from the start has to see what someone sees who has only just come back.
//!
//! `GAMES` widens the search and `GAME_SEED` pins it. With `TRANSCRIPT` set to a file, what each
//! client was told and did is written there, a line of JSON per event.

use std::{
    cell::RefCell,
    collections::{BTreeMap, BTreeSet},
    fs,
    io::Write,
    rc::Rc,
    time::Duration,
};

use fuiz_client::{
    Host, Message, Player, Practice, Quiz,
    view::{Answer, HostView, PlayerView, RecapEntry, SlideView, Task},
};
use fuiz_game::{
    AlarmMessage, SyncMessage, UpdateMessage,
    game::{Game, IncomingMessage, State},
    session::Tunnel,
    settings::Settings,
    tick::{Rng, Tick},
    time::Timestamp,
    wal::{Event, apply},
    watcher::{Id, ValueKind},
};
use fuiz_protocol::{
    game::Verdict,
    slides::{multiple_choice::AnswerMode, pin::Point},
};
use serde_json::{Value as Json, json};

#[derive(Clone, Copy)]
struct Moment(Timestamp, u64);
struct Seeded(fastrand::Rng);

impl Tick for Moment {
    type Rng = Seeded;
    fn now(self) -> Timestamp {
        self.0
    }
    fn rng(self) -> Seeded {
        Seeded(fastrand::Rng::with_seed(self.1))
    }
}

impl Rng for Seeded {
    fn usize(&mut self, range: std::ops::Range<usize>) -> usize {
        self.0.usize(range)
    }
    fn fill(&mut self, bytes: &mut [u8]) {
        self.0.fill(bytes);
    }
}

type Lines = Rc<RefCell<BTreeMap<Id, Vec<String>>>>;

struct Line(Id, Lines);

impl Line {
    fn push(&self, text: String) {
        if let Some(line) = self.1.borrow_mut().get_mut(&self.0) {
            line.push(text);
        }
    }
}

impl Tunnel for Line {
    fn send_message(&self, message: &UpdateMessage) {
        self.push(serde_json::to_string(message).unwrap());
    }
    fn send_state(&self, message: &SyncMessage) {
        self.push(serde_json::to_string(message).unwrap());
    }
    fn close(self) {}
}

enum Client {
    Host(Box<Host>),
    Player(Box<Player>),
}

impl Client {
    fn screen(&self) -> Json {
        match self {
            Client::Host(host) => serde_json::to_value(host.view()).unwrap(),
            Client::Player(player) => serde_json::to_value(player.view()).unwrap(),
        }
    }
}

struct Table {
    game: Game,
    lines: Lines,
    clients: BTreeMap<Id, Client>,
    names: BTreeMap<Id, String>,
    now: u64,
    alarm: Option<(AlarmMessage, u64)>,
    rng: fastrand::Rng,
    transcript: Vec<Json>,
    teams: bool,
    quiz: Json,
    /// What each player answered last, and to which slide
    answered: BTreeMap<Id, (u32, Answer)>,
}

impl Table {
    fn ms(&self) -> f64 {
        #[allow(clippy::cast_precision_loss)]
        {
            (self.now / 1_000_000) as f64
        }
    }

    fn note(&mut self, id: Id, what: &str, content: impl Into<Json>) {
        let now = self.ms();
        self.transcript
            .push(json!({ "id": id, "now": now, what: content.into() }));
    }

    /// Lets something happen, and everyone hear of it. What they send in return happens too.
    fn happen(&mut self, event: &Event) {
        let mut alarm = None;
        let lines = Rc::clone(&self.lines);
        let tick = Moment(Timestamp::from_nanos_since_epoch(self.now), self.rng.u64(..));
        let _ = apply(
            &mut self.game,
            event,
            tick,
            |message: AlarmMessage, delay: Duration| alarm = Some((message, delay)),
            |id: Id| lines.borrow().contains_key(&id).then(|| Line(id, Rc::clone(&lines))),
        );
        if let Some((message, delay)) = alarm {
            self.alarm = Some((message, self.now + u64::try_from(delay.as_nanos()).unwrap()));
        }
        let heard: Vec<(Id, Vec<String>)> = self
            .lines
            .borrow_mut()
            .iter_mut()
            .map(|(id, line)| (*id, std::mem::take(line)))
            .collect();
        let now = self.ms();
        for (id, texts) in heard {
            for text in texts {
                self.note(id, "hears", json!(text));
                assert!(Message::read(&text).is_some(), "not understood: {text}");
                let send = match self.clients.get_mut(&id).unwrap() {
                    Client::Host(host) => {
                        let update = host.receive(&text);
                        assert!(!update.not_ours);
                        self.note(id, "host", serde_json::to_value(update).unwrap());
                        None
                    }
                    Client::Player(player) => {
                        let update = player.receive(&text, now);
                        self.note(id, "player", serde_json::to_value(&update).unwrap());
                        if let Some(entry) = update.recap.iter().flatten().last() {
                            self.check_verdict(id, entry);
                        }
                        if let Some(name) = update.name {
                            self.names.insert(id, name);
                        }
                        update.send
                    }
                };
                if let Some(text) = send {
                    self.send(id, &text);
                }
            }
        }
    }

    fn send(&mut self, id: Id, text: &str) {
        self.note(id, "says", json!(text));
        let message: IncomingMessage = serde_json::from_str(text).unwrap_or_else(|_| panic!("not taken: {text}"));
        self.happen(&Event::Received(id, message));
    }

    /// What someone sees who comes back right now.
    fn fresh(&self, id: Id) -> Json {
        let kind = if matches!(self.clients[&id], Client::Host(_)) {
            ValueKind::Host
        } else {
            ValueKind::Player
        };
        let lines = Rc::clone(&self.lines);
        let find = |id: Id| lines.borrow().contains_key(&id).then(|| Line(id, Rc::clone(&lines)));
        let state = self
            .game
            .state_message(Timestamp::from_nanos_since_epoch(self.now), id, kind, find);
        let text = serde_json::to_string(&state).unwrap();
        let mut client = if kind == ValueKind::Host {
            Client::Host(Box::new(Host::new()))
        } else {
            Client::Player(Box::new(Player::new("12345", None)))
        };
        match &mut client {
            Client::Host(host) => drop(host.receive(&text)),
            Client::Player(player) => {
                player.receive(r#"{"Game":{"NameAssign":"me"}}"#, 0.0);
                player.receive(&text, 0.0);
            }
        }
        client.screen()
    }

    /// What the server makes of an answer is what the player was shown, and what practice makes of
    /// it too.
    fn check_verdict(&self, id: Id, entry: &RecapEntry) {
        let Some((_, answer)) = self.answered.get(&id).filter(|(index, _)| *index == entry.index) else {
            return;
        };
        // It came in too late, or a teammate was faster.
        if self.teams || entry.verdict == Verdict::Unanswered {
            return;
        }
        if let Client::Player(player) = &self.clients[&id]
            && let Some(PlayerView::Slide { index, slide, .. }) = player.view()
            && index == entry.index
            && let SlideView::Results { verdict, .. } = slide
        {
            assert_eq!(verdict, entry.verdict, "{answer:?} to {}", entry.question);
        }

        let slide = &self.quiz["slides"][entry.index as usize];
        // Alone there is no vote.
        if !slide["Brainstorm"].is_null() {
            return;
        }
        let mut practice = Practice::new(Quiz::from(&json!({ "slides": [slide] })), 0);
        practice.answer(answer.clone());
        practice.next();
        let mut alone = practice.view().recap.remove(0);
        assert!(practice.view().slide.is_none());
        (alone.index, alone.number, alone.points) = (entry.index, entry.number, entry.points);
        // Which are mixed up anew,
        alone.symbols.clone_from(&entry.symbols);
        // whoever wasn't there for the results doesn't know what there was to pick from,
        if entry.choices.is_none() {
            alone.choices = None;
        }
        // and what others would see is evened out.
        if ["TypeAnswer", "FreeText"].iter().any(|kind| !slide[kind].is_null()) {
            alone.answer.clone_from(&entry.answer);
        }
        assert_eq!(&alone, entry, "practice sees {answer:?} another way");
    }

    fn check(&self) {
        for (id, client) in &self.clients {
            if !self.lines.borrow().contains_key(id)
                || !matches!(client, Client::Host(_)) && !self.names.contains_key(id)
            {
                continue;
            }
            let is_player = matches!(client, Client::Player(_));
            let has_team = is_player && self.teams;
            let (mut followed, mut fresh) = (client.screen(), self.fresh(*id));
            for screen in [&mut followed, &mut fresh] {
                let Some(screen) = screen.as_object_mut() else { continue };
                // The rest of a player's points come in a message of their own.
                screen.remove("score");
                // Players hear how many are waiting when they arrive, and not of those after.
                if screen["kind"] == "Waiting" {
                    screen.remove("player_count");
                }
                let Some(slide) = screen.get_mut("slide").and_then(Json::as_object_mut) else {
                    continue;
                };
                // Nobody is told how many answered when somebody leaves,
                slide.remove("answered_count");
                // or how an answer did that they gave before,
                slide.remove("verdict");
                for part in ["task", "outcome"] {
                    let Some(part) = slide.get_mut(part).and_then(Json::as_object_mut) else {
                        continue;
                    };
                    // nor their own answer again.
                    part.remove("given");
                    if part["kind"] == "Brainstorm" {
                        part.remove("ideas");
                        part.remove("votes");
                    }
                    // Ideas only reach players once they can be voted on, unless they come back.
                    if is_player && part["kind"] == "Ideas" {
                        part.remove("ideas");
                    }
                    // Teammates share the answers between them, dealt anew when one comes back.
                    if has_team && let Some(choices) = part.get_mut("choices").and_then(Json::as_array_mut) {
                        choices.fill(Json::Null);
                    }
                }
                if let Some(outcome) = slide.get_mut("outcome").and_then(Json::as_object_mut) {
                    outcome.remove("answered_count");
                }
            }
            assert_eq!(followed, fresh, "someone who came back sees something else");
        }
    }

    /// An answer such as a player might give to what is on their screen.
    fn some_answer(&mut self, id: Id) -> Option<Answer> {
        let Client::Player(player) = &self.clients[&id] else {
            return None;
        };
        if !player.owes_answer() {
            return None;
        }
        let Some(PlayerView::Slide {
            slide: SlideView::Open { task, .. },
            ..
        }) = player.view()
        else {
            panic!("there is nothing to answer");
        };
        let rng = &mut self.rng;
        Some(match task {
            Task::MultipleChoice {
                choices, answer_mode, ..
            } => {
                let of = choices.len() as u32;
                if answer_mode == AnswerMode::MultipleAnswers {
                    Answer::Picks((0..rng.u32(1..=of)).map(|_| rng.u32(..of)).collect())
                } else {
                    Answer::Pick(rng.u32(..of))
                }
            }
            Task::Poll { choices, .. } => Answer::Pick(rng.u32(..choices.len() as u32)),
            Task::TypeAnswer { .. } => Answer::Text(["hello", "no", "Straße"][rng.usize(..3)].into()),
            Task::Order { mut items, .. } => {
                rng.shuffle(&mut items);
                Answer::Texts(items)
            }
            Task::Slider { .. } => Answer::Number([0.1 + 0.2, 1.0, 3.0][rng.usize(..3)]),
            #[allow(clippy::cast_precision_loss)]
            Task::Scale { points, .. } => Answer::Number(points[0] as f64),
            Task::Pin { .. } => Answer::Point(Point { x: rng.f64(), y: 0.5 }),
            Task::Votes { ideas, .. } if ideas.is_empty() => Answer::Picks(vec![]),
            Task::Votes { ideas, .. } => Answer::Picks(vec![rng.u32(..ideas.len() as u32)]),
            Task::FreeText { .. } | Task::Ideas { .. } => {
                Answer::Texts(vec![["zoo", "sea", "city"][rng.usize(..3)].into()])
            }
        })
    }
}

fn some_quiz(rng: &mut fastrand::Rng) -> Json {
    let picture = json!({ "Image": { "Corkboard": { "id": "abc", "alt": "a map" } } });
    let mut slides: Vec<Json> = vec![
        json!({ "MultipleChoice": { "answer_mode": if rng.bool() { "SingleAnswer" } else { "MultipleAnswers" },
            "explanation": "because", "media": picture, "answers": [
                { "content": { "Text": "a" }, "correct": true }, { "content": { "Text": "b" }, "correct": false },
                { "content": { "Media": picture }, "correct": true }] } }),
        json!({ "TypeAnswer": { "answers": ["Hello"], "case_sensitive": rng.bool(), "explanation": "because" } }),
        json!({ "Order": { "answers": ["a", "b", "b", "c"], "axis_labels": { "from": "low", "to": null } } }),
        json!({ "Slider": { "range": { "min": 0, "max": 9.5, "step": 0.1 }, "correct": 0.3, "tolerance": 0.7, "unit": "km" } }),
        json!({ "Scale": { "min": 1, "max": 5, "labels": { "low": "no", "high": "yes" }, "style": "Agreement", "points_awarded": 0 } }),
        json!({ "Poll": { "answers": [{ "Text": "yes" }, { "Media": picture }], "points_awarded": 0 } }),
        json!({ "Pin": { "media": picture, "correct_area": { "Rectangle": { "x": 0.1, "y": 0.1, "width": 0.5, "height": 0.8 } } } }),
        json!({ "Pin": { "media": picture, "correct_area": null, "points_awarded": 0 } }),
        json!({ "FreeText": { "mode": "WordCloud", "max_entries": 2, "max_entry_length": 20, "points_awarded": 0 } }),
        json!({ "Brainstorm": { "max_ideas_per_player": 2, "max_votes_per_player": 2, "max_idea_length": 20, "points_awarded": 0 } }),
        json!({ "InfoSlide": { "title": "info", "body": "words" } }),
    ];
    rng.shuffle(&mut slides);
    slides.truncate(rng.usize(1..=slides.len()));
    for slide in &mut slides {
        let (kind, body) = slide.as_object_mut().unwrap().iter_mut().next().unwrap();
        let some_time = |rng: &mut fastrand::Rng| if rng.bool() { json!(5000) } else { Json::Null };
        let times: &[&str] = match kind.as_str() {
            "InfoSlide" => &["duration"],
            "Brainstorm" => &[
                "introduce_slide",
                "introduce_question",
                "idea_time_limit",
                "vote_time_limit",
            ],
            _ => &["introduce_slide", "introduce_question", "time_limit"],
        };
        for time in times {
            body[time] = some_time(rng);
        }
        if kind != "InfoSlide" {
            body["title"] = json!(format!("What about {kind}?"));
            if body["points_awarded"].is_null() {
                body["points_awarded"] = json!(1000);
            }
        }
    }
    json!({ "title": "quiz", "slides": slides })
}

#[allow(clippy::too_many_lines)]
fn play(seed: u64) -> Vec<Json> {
    let mut rng = fastrand::Rng::with_seed(seed);
    let quiz = some_quiz(&mut rng);
    let teams = match rng.u8(..4) {
        0 => json!({ "size": 2, "assign_random": true }),
        1 => json!({ "size": 2, "assign_random": false }),
        _ => Json::Null,
    };
    let with_teams = !teams.is_null();
    let options = json!({
        "random_names": if rng.u8(..5) == 0 { json!({ "Petname": 2 }) } else { Json::Null },
        "show_answers": rng.bool(), "no_leaderboard": rng.u8(..5) == 0, "teams": teams,
        "auto_advance": { "enabled": rng.bool(), "team_display": null, "results": 2000, "leaderboard": null, "info_slide": 2000 },
    });
    let new_id = |rng: &mut fastrand::Rng| -> Id {
        let (a, b) = (rng.u32(..), rng.u64(..) & 0xffff_ffff_ffff);
        serde_json::from_value(json!(format!("{a:08x}-0000-4000-8000-{b:012x}"))).unwrap()
    };
    let host = new_id(&mut rng);
    let game = Game::new(
        serde_json::from_value(quiz.clone()).unwrap(),
        serde_json::from_value(options).unwrap(),
        host,
        &Settings::default(),
    );
    let mut table = Table {
        game,
        lines: Lines::default(),
        clients: [(host, Client::Host(Box::new(Host::new())))].into(),
        names: BTreeMap::new(),
        now: 1_750_000_000_000_000_000,
        alarm: None,
        rng: fastrand::Rng::with_seed(seed ^ 0xf00d),
        transcript: Vec::new(),
        teams: with_teams,
        quiz: quiz.clone(),
        answered: BTreeMap::new(),
    };
    table.note(host, "joins", json!("Host"));
    table.lines.borrow_mut().insert(host, Vec::new());
    table.happen(&Event::Rejoined(host));

    let players: Vec<Id> = (0..rng.usize(1..=4)).map(|_| new_id(&mut rng)).collect();
    for (number, &id) in players.iter().enumerate() {
        table.note(id, "joins", json!("Player"));
        table
            .clients
            .insert(id, Client::Player(Box::new(Player::new("12345", None))));
        table.lines.borrow_mut().insert(id, Vec::new());
        table.happen(&Event::Joined(id));
        let Some(Client::Player(player)) = table.clients.get_mut(&id) else {
            unreachable!()
        };
        if matches!(player.view(), Some(PlayerView::NameChoose { .. })) {
            let name = format!("Player {number}");
            let update = player.choose_name(&name);
            table.note(id, "names", json!(name));
            table.send(id, &update.send.unwrap());
        }
        table.check();
    }

    for step in 0.. {
        assert!(step < 2000, "the game never ends");
        table.now += rng.u64(1..900) * 1_000_000;
        let id = players[rng.usize(..players.len())];
        let connected = table.lines.borrow().contains_key(&id);
        match rng.u8(..20) {
            0 if connected => {
                table.lines.borrow_mut().remove(&id);
                table.happen(&Event::Left(id));
            }
            1..=3 if !connected => {
                table.note(id, "returns", json!(true));
                let now = table.ms();
                let Some(Client::Player(player)) = table.clients.get_mut(&id) else {
                    unreachable!()
                };
                player.doubt_answer(now);
                player.reconnect();
                table.lines.borrow_mut().insert(id, Vec::new());
                table.happen(&Event::Rejoined(id));
            }
            4..=14 if connected => {
                if let Some(answer) = table.some_answer(id) {
                    table.note(id, "answers", serde_json::to_value(&answer).unwrap());
                    let now = table.ms();
                    let Some(Client::Player(player)) = table.clients.get_mut(&id) else {
                        unreachable!()
                    };
                    if let Some(PlayerView::Slide { index, .. }) = player.view() {
                        table.answered.insert(id, (index, answer.clone()));
                    }
                    let update = player.answer(answer, now);
                    assert!(!player.owes_answer());
                    table.send(id, &update.send.expect("it goes out at once"));
                }
            }
            15..=17 => {
                let Some(Client::Host(own)) = table.clients.get_mut(&host) else {
                    unreachable!()
                };
                if let Some(HostView::Slide {
                    slide: SlideView::Results { .. },
                    ..
                }) = own.view()
                {
                    let ask = own.request_responses().send.unwrap();
                    table.note(host, "asks", json!(true));
                    table.send(host, &ask);
                }
                let Some(Client::Host(own)) = table.clients.get_mut(&host) else {
                    unreachable!()
                };
                if let Some(next) = own.next().send {
                    assert!(!own.can_advance());
                    table.note(host, "advances", json!(true));
                    table.send(host, &next);
                    let Some(Client::Host(own)) = table.clients.get(&host) else {
                        unreachable!()
                    };
                    assert!(
                        own.can_advance() || matches!(table.game.state, State::Done),
                        "the server didn't take {next}"
                    );
                }
            }
            _ => {
                if let Some((message, due)) = table.alarm.take() {
                    table.now = table.now.max(due);
                    table.happen(&Event::Alarm(message));
                }
            }
        }
        table.check();
        if matches!(table.game.state, State::Done) {
            break;
        }
    }
    table.transcript
}

#[test]
fn everyone_can_follow_any_game() {
    let setting = |name: &str| std::env::var(name).ok().and_then(|value| value.parse::<u64>().ok());
    let seeds = match setting("GAME_SEED") {
        Some(seed) => seed..seed + 1,
        None => 0..setting("GAMES").unwrap_or(200),
    };
    let mut file = std::env::var("TRANSCRIPT")
        .ok()
        .map(|path| std::fs::File::create(path).unwrap());
    for seed in seeds {
        let transcript = std::panic::catch_unwind(|| play(seed)).unwrap_or_else(|_| panic!("in game {seed}"));
        if let Some(file) = &mut file {
            writeln!(file, "{}", json!({ "game": seed })).unwrap();
            for line in transcript {
                writeln!(file, "{line}").unwrap();
            }
        }
    }
}

/// Everything a message shows about what messages can look like: which fields there are and what
/// can be in them.
fn facts(value: &Json, at: &str, found: &mut BTreeSet<String>) {
    let what = match value {
        Json::Null => "null",
        Json::Bool(_) => "bool",
        Json::Number(_) => "number",
        // The names of things matter, such as "MultipleAnswers", but not what somebody wrote.
        Json::String(name) if name.starts_with(char::is_uppercase) && name.chars().all(char::is_alphabetic) => name,
        Json::String(_) => "text",
        Json::Array(items) => {
            for item in items {
                facts(item, &format!("{at}[]"), found);
            }
            "list"
        }
        Json::Object(fields) => {
            for (name, value) in fields {
                facts(value, &format!("{at}.{name}"), found);
            }
            "fields"
        }
    };
    found.insert(format!("{at}: {what}"));
}

/// What there is to say that random games don't get to.
fn rarely_heard() -> Vec<String> {
    use fuiz_game::game::{SyncMessage, UpdateMessage};
    use fuiz_protocol::game::{JoinError, NameError, TeamMember, TeamRoster};

    let member = |name, connected| TeamMember { name, connected };
    let roster = TeamRoster {
        name: "Quick Foxes",
        members: vec![member("Mia", true), member("Ben", false)],
    };
    [
        UpdateMessage::IdAssign(uuid::Uuid::nil()),
        UpdateMessage::Kicked,
        UpdateMessage::CannotJoin(JoinError::MaximumPlayers),
        UpdateMessage::CannotJoin(JoinError::Locked),
        UpdateMessage::NameError(NameError::Used),
        UpdateMessage::NameError(NameError::Assigned),
        UpdateMessage::NameError(NameError::Empty),
        UpdateMessage::NameError(NameError::Sinful),
        UpdateMessage::NameError(NameError::TooLong),
        UpdateMessage::TeamRosters(vec![roster]),
        UpdateMessage::TeammateSelected { name: "Ben" },
        UpdateMessage::TeammateSuggestions {
            suggestions: vec!["Ben"],
        },
        UpdateMessage::TeammateDeselected { name: "Ben" },
    ]
    .into_iter()
    .map(|message| serde_json::to_string(&fuiz_game::UpdateMessage::from(message)).unwrap())
    .chain([serde_json::to_string(&fuiz_game::SyncMessage::from(SyncMessage::NotAllowed)).unwrap()])
    .collect()
}

fn rarely_said() -> Vec<Json> {
    use fuiz_protocol::{IncomingGhostMessage as Ghost, IncomingHostMessage as Host, IncomingPlayerMessage as Player};

    let ghosts = [Ghost::DemandId, Ghost::ClaimId(uuid::Uuid::nil())].map(IncomingMessage::Ghost);
    let hosts = [
        Host::Index(2),
        Host::Lock(true),
        Host::AutoAdvance(true),
        Host::Kick("Mia".into()),
        Host::RequestTeamRosters,
        Host::End,
    ]
    .map(IncomingMessage::Host);
    let players = [
        Player::SearchTeammate("be".into()),
        Player::DeselectTeammate("Ben".into()),
    ]
    .map(IncomingMessage::Player);
    ghosts
        .iter()
        .chain(&hosts)
        .chain(&players)
        .map(|message| serde_json::to_value(message).unwrap())
        .collect()
}

/// Keeps everything that is said in many games with the protocol, whose tests make sure that it is
/// understood forever after. Of messages that look the same there is only one.
#[test]
#[ignore = "it writes to the repository. RECORD is the date to keep them under"]
fn record() {
    let mut kept: BTreeMap<&str, (BTreeSet<String>, String)> = BTreeMap::new();
    let heard = rarely_heard().into_iter().map(|text| json!({ "hears": text }));
    let said = rarely_said().into_iter().map(|message| json!({ "says": message }));
    for line in (0..300).flat_map(play).chain(heard).chain(said) {
        for by in ["hears", "says"] {
            let content = match line.get(by) {
                Some(Json::String(text)) => serde_json::from_str(text).unwrap(),
                Some(content) => content.clone(),
                None => continue,
            };
            let (known, all) = kept.entry(by).or_default();
            let mut found = BTreeSet::new();
            facts(&content, "", &mut found);
            if !found.is_subset(known) {
                known.append(&mut found);
                all.push_str(&content.to_string());
                all.push('\n');
            }
        }
    }
    let date = std::env::var("RECORD").expect("a date to keep them under");
    let folder = "../shared/protocol/tests/messages";
    fs::create_dir_all(folder).unwrap();
    fs::write(format!("{folder}/{date}-from-server.jsonl"), &kept["hears"].1).unwrap();
    fs::write(format!("{folder}/{date}-from-apps.jsonl"), &kept["says"].1).unwrap();
}
