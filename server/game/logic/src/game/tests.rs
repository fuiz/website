use std::time::Duration;

use garde::Validate;

use super::*;
use crate::options::{AutoAdvance, Profanity};
use crate::tick::testing::TestTick;
use crate::time::test_now;
use fuiz_quiz::options::Presentation;
use serde_json;

fn test_settings() -> crate::settings::Settings {
    crate::settings::Settings::default()
}

#[cfg(feature = "serializable")]
#[test]
fn test_state_serialization() {
    let waiting_state = State::WaitingScreen;
    let json = serde_json::to_string(&waiting_state).unwrap();
    let _deserialized: State = serde_json::from_str(&json).unwrap();

    let team_state = State::TeamDisplay;
    let json = serde_json::to_string(&team_state).unwrap();
    let _deserialized: State = serde_json::from_str(&json).unwrap();

    let done_state = State::Done;
    let json = serde_json::to_string(&done_state).unwrap();
    let _deserialized: State = serde_json::from_str(&json).unwrap();
}

#[test]
fn test_team_options_serialization() {
    let team_options = TeamOptions {
        size: 3,
        assign_random: true,
    };

    let json = serde_json::to_string(&team_options).unwrap();
    let deserialized: TeamOptions = serde_json::from_str(&json).unwrap();

    assert_eq!(team_options.size, deserialized.size);
    assert_eq!(team_options.assign_random, deserialized.assign_random);
}

#[test]
fn test_team_options_validation() {
    use garde::Validate;

    let valid_config = TeamOptions {
        size: 3,
        assign_random: false,
    };
    assert!(valid_config.validate_with(&test_settings()).is_ok());

    let invalid_config = TeamOptions {
        size: 0, // Should be invalid
        assign_random: true,
    };
    assert!(invalid_config.validate_with(&test_settings()).is_err());
}

#[test]
fn test_game_options_serialization() {
    let game_options = Options {
        random_names: Some(NameStyle::default()),
        show_answers: false,
        no_leaderboard: false,
        ignore_speed: false,
        teams: None,
        profanity: Profanity::Censor,
        auto_advance: AutoAdvance::default(),
        presentation: Presentation::default(),
    };

    let json = serde_json::to_string(&game_options).unwrap();
    let deserialized: Options = serde_json::from_str(&json).unwrap();

    assert_eq!(game_options.show_answers, deserialized.show_answers);
    assert_eq!(game_options.no_leaderboard, deserialized.no_leaderboard);
    assert_eq!(game_options.teams.is_none(), deserialized.teams.is_none());
}

#[test]
fn test_game_options_with_teams() {
    let team_options = TeamOptions {
        size: 4,
        assign_random: false,
    };

    let game_options = Options {
        random_names: None,
        show_answers: true,
        no_leaderboard: true,
        ignore_speed: false,
        teams: Some(team_options),
        profanity: Profanity::Censor,
        auto_advance: AutoAdvance::default(),
        presentation: Presentation::default(),
    };

    let json = serde_json::to_string(&game_options).unwrap();
    let deserialized: Options = serde_json::from_str(&json).unwrap();

    assert!(deserialized.teams.is_some());
    assert_eq!(deserialized.teams.unwrap().size, 4);
}

fn create_test_fuiz() -> crate::Fuiz {
    // Use serde deserialization to create test data since fields are private
    let fuiz_json = r#"{
        "title": "Test Quiz",
        "slides": [
            {
                "MultipleChoice": {
                    "title": "Test Question",
                    "media": null,
                    "introduce_question": 5000000000,
                    "time_limit": 30000000000,
                    "points_awarded": 1000,
                    "answers": [
                        {
                            "correct": true,
                            "content": {
                                "Text": "Correct Answer"
                            }
                        },
                        {
                            "correct": false,
                            "content": {
                                "Text": "Wrong Answer"
                            }
                        }
                    ]
                }
            }
        ]
    }"#;

    serde_json::from_str(fuiz_json).expect("Failed to deserialize test fuiz")
}

#[test]
fn test_game_new_without_teams() {
    let fuiz = create_test_fuiz();
    let options = Options {
        random_names: None,
        show_answers: false,
        no_leaderboard: false,
        ignore_speed: false,
        teams: None,
        profanity: Profanity::Censor,
        auto_advance: AutoAdvance::default(),
        presentation: Presentation::default(),
    };
    let host_id = crate::watcher::Id::new();

    let game = Game::new(fuiz, options, host_id, &test_settings());

    assert!(matches!(game.state, State::WaitingScreen));
    assert!(!game.locked);
    assert!(game.team_manager.is_none());
    assert!(!game.options.show_answers);
    assert!(!game.options.no_leaderboard);
}

#[test]
fn test_game_new_with_teams() {
    let fuiz = create_test_fuiz();
    let team_options = TeamOptions {
        size: 3,
        assign_random: true,
    };
    let options = Options {
        random_names: Some(NameStyle::default()),
        show_answers: true,
        no_leaderboard: true,
        ignore_speed: false,
        teams: Some(team_options),
        profanity: Profanity::Censor,
        auto_advance: AutoAdvance::default(),
        presentation: Presentation::default(),
    };
    let host_id = crate::watcher::Id::new();

    let game = Game::new(fuiz, options, host_id, &test_settings());

    assert!(matches!(game.state, State::WaitingScreen));
    assert!(!game.locked);
    assert!(game.team_manager.is_some());
    assert!(game.options.show_answers);
    assert!(game.options.no_leaderboard);
}

#[test]
fn test_game_set_state() {
    let fuiz = create_test_fuiz();
    let options = Options::default();
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    assert!(matches!(game.state, State::WaitingScreen));

    game.set_state(State::TeamDisplay);
    assert!(matches!(game.state, State::TeamDisplay));

    game.set_state(State::Done);
    assert!(matches!(game.state, State::Done));
}

#[test]
fn test_game_leaderboard_id_without_teams() {
    let fuiz = create_test_fuiz();
    let options = Options::default();
    let host_id = crate::watcher::Id::new();
    let game = Game::new(fuiz, options, host_id, &test_settings());

    let player_id = crate::watcher::Id::new();
    let leaderboard_id = game.leaderboard_id(player_id);

    assert_eq!(player_id, leaderboard_id);
}

#[test]
fn test_game_leaderboard_id_with_teams() {
    let fuiz = create_test_fuiz();
    let team_options = TeamOptions {
        size: 2,
        assign_random: false,
    };
    let options = Options {
        teams: Some(team_options),
        ..Default::default()
    };
    let host_id = crate::watcher::Id::new();
    let game = Game::new(fuiz, options, host_id, &test_settings());

    let player_id = crate::watcher::Id::new();
    let leaderboard_id = game.leaderboard_id(player_id);

    // When no team is assigned, should fall back to player_id
    assert_eq!(player_id, leaderboard_id);
}

#[test]
fn test_game_score_no_score() {
    let fuiz = create_test_fuiz();
    let options = Options::default();
    let host_id = crate::watcher::Id::new();
    let game = Game::new(fuiz, options, host_id, &test_settings());

    let player_id = crate::watcher::Id::new();
    let score = game.score(player_id);

    assert!(score.is_none());
}

#[test]
fn test_game_debug_format() {
    let fuiz = create_test_fuiz();
    let options = Options::default();
    let host_id = crate::watcher::Id::new();
    let game = Game::new(fuiz, options, host_id, &test_settings());

    let debug_string = format!("{game:?}");
    assert!(debug_string.contains("Game"));
    assert!(debug_string.contains("fuiz"));
}

#[test]
fn test_leaderboard_message_serialization() {
    let current_data = [("Player1", 100u64)];
    let prior_data = [("Player1", 50u64)];

    let leaderboard_msg = LeaderboardMessage {
        current: current_data.to_vec(),
        prior: prior_data.to_vec(),
    };

    let json = serde_json::to_string(&leaderboard_msg).unwrap();
    // Note: LeaderboardMessage only implements Serialize, not Deserialize
    assert!(json.contains("Player1"));
    assert!(json.contains("100"));
    assert!(json.contains("50"));
}

// Create a mock tunnel for testing
#[derive(Debug, Clone)]
struct MockTunnel {
    messages: std::sync::Arc<std::sync::Mutex<Vec<String>>>,
}

impl MockTunnel {
    fn new() -> Self {
        Self {
            messages: std::sync::Arc::new(std::sync::Mutex::new(Vec::new())),
        }
    }
}

impl crate::session::Tunnel for MockTunnel {
    fn send_message(&self, message: &crate::UpdateMessage) {
        let json = serde_json::to_string(message).unwrap_or_default();
        self.messages.lock().unwrap().push(json);
    }

    fn send_state(&self, message: &crate::SyncMessage) {
        let json = serde_json::to_string(message).unwrap_or_default();
        self.messages.lock().unwrap().push(json);
    }

    fn close(self) {
        // Mock implementation - just drop
    }
}

#[test]
fn test_game_add_unassigned() {
    let fuiz = create_test_fuiz();
    let options = Options::default();
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    let unassigned_id = crate::watcher::Id::new();
    let tunnel = MockTunnel::new();
    let tunnel_finder = |id: crate::watcher::Id| {
        if id == unassigned_id {
            Some(tunnel.clone())
        } else {
            None
        }
    };

    assert!(
        game.add_unassigned(unassigned_id, TestTick::default(), tunnel_finder)
            .is_ok()
    );

    // Should have added unassigned watcher
    assert!(game.watchers.has_watcher(unassigned_id));
}

#[test]
fn test_game_update_player_with_name() {
    let fuiz = create_test_fuiz();
    let options = Options::default();
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    let player_id = crate::watcher::Id::new();
    let tunnel = MockTunnel::new();
    let tunnel_finder = |id: crate::watcher::Id| {
        if id == player_id { Some(tunnel.clone()) } else { None }
    };

    // Add as unassigned first
    assert!(
        game.add_unassigned(player_id, TestTick::default(), tunnel_finder)
            .is_ok()
    );

    // Update to player with name
    game.update_player_with_name(player_id, "TestPlayer", test_now(), tunnel_finder);

    // Should still have the watcher
    assert!(game.watchers.has_watcher(player_id));
}

#[test]
fn test_game_mark_as_done() {
    let fuiz = create_test_fuiz();
    let options = Options::default();
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    let tunnel_finder = |_: crate::watcher::Id| None::<MockTunnel>;

    game.mark_as_done(tunnel_finder);

    assert!(matches!(game.state, State::Done));
}

#[test]
fn test_incoming_message_deserialization() {
    // Test IncomingMessage enum deserialization
    let host_message_json = r#"{"Host": {"Next": {"Slide": {"MultipleChoice": {"index": 2, "phase": "Answers"}}}}}"#;
    let host_message: IncomingMessage = serde_json::from_str(host_message_json).unwrap();
    assert!(matches!(
        host_message,
        IncomingMessage::Host(IncomingHostMessage::Next(HostScreen::Slide(
            SlidePosition::MultipleChoice {
                index: 2,
                phase: crate::slides::multiple_choice::Phase::Answers,
            }
        )))
    ));

    // Lobby / Summary screens serialize as bare unit variants.
    let lobby_json = r#"{"Host": {"Next": "Lobby"}}"#;
    let lobby_message: IncomingMessage = serde_json::from_str(lobby_json).unwrap();
    assert!(matches!(
        lobby_message,
        IncomingMessage::Host(IncomingHostMessage::Next(HostScreen::Lobby))
    ));

    let unassigned_message_json = r#"{"Unassigned": {"NameRequest": "Player1"}}"#;
    let unassigned_message: IncomingMessage = serde_json::from_str(unassigned_message_json).unwrap();
    assert!(matches!(unassigned_message, IncomingMessage::Unassigned(_)));

    let player_message_json = r#"{"Player": {"IndexAnswer": 0}}"#;
    let player_message: IncomingMessage = serde_json::from_str(player_message_json).unwrap();
    assert!(matches!(player_message, IncomingMessage::Player(_)));
}

#[test]
fn test_game_play_method() {
    let fuiz = create_test_fuiz();
    let options = Options::default();
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    let tunnel_finder = |_: crate::watcher::Id| None::<MockTunnel>;
    let mut schedule_called = false;
    let mut schedule_message = |_: crate::AlarmMessage, _: std::time::Duration| {
        schedule_called = true;
    };

    game.play(&mut schedule_message, TestTick::default(), tunnel_finder);

    // Should have transitioned to first slide
    assert!(matches!(game.state, State::Slide(_)));
    assert!(schedule_called);
}

#[test]
fn test_game_finish_slide() {
    let fuiz = create_test_fuiz();
    let options = Options::default();
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    let tunnel_finder = |_: crate::watcher::Id| None::<MockTunnel>;
    let schedule_message = |_: crate::AlarmMessage, _: std::time::Duration| {};

    // Start the game to get to first slide
    game.play(schedule_message, TestTick::default(), tunnel_finder);

    // Finish the slide
    game.finish_slide(schedule_message, TestTick::default(), tunnel_finder);

    // Should show leaderboard or be done (depending on options)
    assert!(matches!(game.state, State::Done) || matches!(game.state, State::Leaderboard(_)));
}

#[test]
fn test_game_state_message() {
    let fuiz = create_test_fuiz();
    let options = Options::default();
    let host_id = crate::watcher::Id::new();
    let game = Game::new(fuiz, options, host_id, &test_settings());

    let player_id = crate::watcher::Id::new();
    let tunnel_finder = |_: crate::watcher::Id| None::<MockTunnel>;

    // In the lobby a player is told how many have joined, and the host who.
    let player_msg = game.state_message(test_now(), player_id, crate::watcher::ValueKind::Player, tunnel_finder);
    assert!(matches!(
        player_msg,
        crate::SyncMessage::Game(SyncMessage::WaitingCount(_))
    ));

    let host_msg = game.state_message(test_now(), host_id, crate::watcher::ValueKind::Host, tunnel_finder);
    assert!(matches!(
        host_msg,
        crate::SyncMessage::Game(SyncMessage::WaitingScreen(_))
    ));
}

#[test]
fn test_who_may_send_a_message() {
    // Test IncomingMessage::follows method
    let host_msg = IncomingMessage::Host(IncomingHostMessage::Next(HostScreen::Lobby));
    assert!(may_send(crate::watcher::ValueKind::Host, &host_msg));
    assert!(!may_send(crate::watcher::ValueKind::Player, &host_msg));
    assert!(!may_send(crate::watcher::ValueKind::Unassigned, &host_msg));

    let player_msg = IncomingMessage::Player(IncomingPlayerMessage::IndexAnswer(0));
    assert!(may_send(crate::watcher::ValueKind::Player, &player_msg));
    assert!(!may_send(crate::watcher::ValueKind::Host, &player_msg));
    assert!(!may_send(crate::watcher::ValueKind::Unassigned, &player_msg));

    let unassigned_msg = IncomingMessage::Unassigned(IncomingUnassignedMessage::NameRequest("test".to_string()));
    assert!(may_send(crate::watcher::ValueKind::Unassigned, &unassigned_msg));
    assert!(!may_send(crate::watcher::ValueKind::Host, &unassigned_msg));
    assert!(!may_send(crate::watcher::ValueKind::Player, &unassigned_msg));
}

#[test]
fn test_game_with_team_formation() {
    let fuiz = create_test_fuiz();
    let team_options = TeamOptions {
        size: 2,
        assign_random: false,
    };
    let options = Options {
        teams: Some(team_options),
        ..Default::default()
    };
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    let player1 = crate::watcher::Id::new();
    let player2 = crate::watcher::Id::new();

    let tunnel = MockTunnel::new();
    let tunnel_finder = |id: crate::watcher::Id| {
        if id == player1 || id == player2 {
            Some(tunnel.clone())
        } else {
            None
        }
    };

    // Add two players
    assert!(game.add_unassigned(player1, TestTick::default(), tunnel_finder).is_ok());
    assert!(game.add_unassigned(player2, TestTick::default(), tunnel_finder).is_ok());

    // Assign names to make them players
    assert!(
        game.assign_player_name(player1, "Player1", test_now(), tunnel_finder)
            .is_ok()
    );
    assert!(
        game.assign_player_name(player2, "Player2", test_now(), tunnel_finder)
            .is_ok()
    );

    // Start the game - should move to team display
    let schedule_message = |_: crate::AlarmMessage, _: std::time::Duration| {};
    game.play(schedule_message, TestTick::default(), tunnel_finder);

    assert!(matches!(game.state, State::TeamDisplay));
}

#[test]
fn test_game_locked_behavior() {
    let fuiz = create_test_fuiz();
    let options = Options::default();
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    let unassigned_id = crate::watcher::Id::new();
    let tunnel = MockTunnel::new();
    let tunnel_finder = |id: crate::watcher::Id| {
        if id == unassigned_id {
            Some(tunnel.clone())
        } else {
            None
        }
    };

    // Lock the game
    game.locked = true;

    // A locked game refuses new participants, just like a full one.
    assert_eq!(
        game.add_unassigned(unassigned_id, TestTick::default(), tunnel_finder),
        Err(crate::watcher::Error::Locked)
    );
    assert!(!game.watchers.has_watcher(unassigned_id));

    // Process lock message from host
    let lock_msg = IncomingMessage::Host(IncomingHostMessage::Lock(false));
    let schedule_message = |_: crate::AlarmMessage, _: std::time::Duration| {};

    game.receive_message(host_id, lock_msg, schedule_message, TestTick::default(), tunnel_finder);
    assert!(!game.locked);
}

#[test]
fn test_game_receive_message_invalid_sender() {
    let fuiz = create_test_fuiz();
    let options = Options::default();
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    let player_id = crate::watcher::Id::new();
    let tunnel = MockTunnel::new();
    let tunnel_finder = |id: crate::watcher::Id| {
        if id == player_id { Some(tunnel.clone()) } else { None }
    };

    // Add player
    assert!(
        game.add_unassigned(player_id, TestTick::default(), tunnel_finder)
            .is_ok()
    );
    assert!(
        game.assign_player_name(player_id, "TestPlayer", test_now(), tunnel_finder)
            .is_ok()
    );

    // Try to send host message from player (should be ignored)
    let invalid_msg = IncomingMessage::Host(IncomingHostMessage::Next(HostScreen::Lobby));
    let schedule_message = |_: crate::AlarmMessage, _: std::time::Duration| {};

    game.receive_message(
        player_id,
        invalid_msg,
        schedule_message,
        TestTick::default(),
        tunnel_finder,
    );

    // State should not change since message doesn't follow sender type
    assert!(matches!(game.state, State::WaitingScreen));
}

#[test]
fn test_game_kick_player_from_waiting_screen() {
    let fuiz = create_test_fuiz();
    let options = Options::default();
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    let host_tunnel = MockTunnel::new();
    let player_id = crate::watcher::Id::new();
    let player_tunnel = MockTunnel::new();
    let tunnel_finder = |id: crate::watcher::Id| {
        if id == host_id {
            Some(host_tunnel.clone())
        } else if id == player_id {
            Some(player_tunnel.clone())
        } else {
            None
        }
    };

    assert!(
        game.add_unassigned(player_id, TestTick::default(), tunnel_finder)
            .is_ok()
    );
    assert!(
        game.assign_player_name(player_id, "Victim", test_now(), tunnel_finder)
            .is_ok()
    );

    let schedule_message = |_: crate::AlarmMessage, _: std::time::Duration| {};
    game.receive_message(
        host_id,
        IncomingMessage::Host(IncomingHostMessage::Kick("Victim".to_owned())),
        schedule_message,
        TestTick::default(),
        tunnel_finder,
    );

    // Watcher fully removed; reconnect attempts hit `has_watcher` and miss.
    assert!(!game.watchers.has_watcher(player_id));
    // Name freed so someone else can claim it.
    let new_id = crate::watcher::Id::new();
    assert!(game.add_unassigned(new_id, TestTick::default(), tunnel_finder).is_ok());
    assert!(
        game.assign_player_name(new_id, "Victim", test_now(), tunnel_finder)
            .is_ok()
    );

    let player_msgs = player_tunnel.messages.lock().unwrap();
    assert!(player_msgs.iter().any(|m| m.contains("Kicked")));
    let host_msgs = host_tunnel.messages.lock().unwrap();
    assert!(host_msgs.iter().any(|m| m.contains("PlayerLeft")));
}

#[test]
fn test_game_rejoin_after_kick_admits_fresh_player() {
    let fuiz = create_test_fuiz();
    let options = Options::default();
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    let player_id = crate::watcher::Id::new();
    let player_tunnel = MockTunnel::new();
    let tunnel_finder = |id: crate::watcher::Id| {
        if id == player_id {
            Some(player_tunnel.clone())
        } else {
            None
        }
    };

    assert!(
        game.add_unassigned(player_id, TestTick::default(), tunnel_finder)
            .is_ok()
    );
    assert!(
        game.assign_player_name(player_id, "Victim", test_now(), tunnel_finder)
            .is_ok()
    );
    game.kick_watcher(player_id, tunnel_finder);
    assert!(!game.watchers.has_watcher(player_id));

    // The client still holds its old id and reconnects with it. Rather than
    // a silent no-op, rejoin re-admits it as a fresh unnamed participant.
    assert!(game.rejoin(player_id, TestTick::default(), tunnel_finder).is_ok());
    assert!(game.watchers.has_watcher(player_id));
    assert_eq!(
        game.watchers.get_watcher_value(player_id).map(|v| v.kind()),
        Some(crate::watcher::ValueKind::Unassigned)
    );

    // They are prompted to choose a name instead of being stranded.
    let player_msgs = player_tunnel.messages.lock().unwrap();
    assert!(player_msgs.iter().any(|m| m.contains("NameChoose")));
}

#[test]
fn test_game_rejoin_locked_game_is_refused() {
    let fuiz = create_test_fuiz();
    let options = Options::default();
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    let player_id = crate::watcher::Id::new();
    let tunnel_finder = |_: crate::watcher::Id| None::<MockTunnel>;

    game.locked = true;

    // A kicked/new client reconnecting to a locked game is refused, just
    // like one hitting the player cap, so the transport closes it.
    assert_eq!(
        game.rejoin(player_id, TestTick::default(), tunnel_finder),
        Err(crate::watcher::Error::Locked)
    );
    assert!(!game.watchers.has_watcher(player_id));
}

/// The host's response list is the only place a name and an answer meet:
/// the slide knows what was answered but not by whom, and the game knows the
/// names but not the answers. This walks the whole path (join, name, answer,
/// request) and checks the reply carries both.
#[test]
fn requested_responses_name_the_players_who_answered() {
    let fuiz = create_test_fuiz();
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, Options::default(), host_id, &test_settings());

    let host_tunnel = MockTunnel::new();
    let player_id = crate::watcher::Id::new();
    let player_tunnel = MockTunnel::new();
    let tunnel_finder = |id: crate::watcher::Id| {
        if id == host_id {
            Some(host_tunnel.clone())
        } else if id == player_id {
            Some(player_tunnel.clone())
        } else {
            None
        }
    };

    game.watchers
        .add_watcher(host_id, crate::watcher::Value::Host)
        .expect("host joins");
    game.watchers
        .add_watcher(player_id, crate::watcher::Value::Unassigned)
        .expect("player joins");
    game.assign_player_name(player_id, "Ada", test_now(), tunnel_finder)
        .expect("name is free");

    // Start the question and answer it.
    let schedule_message = |_: crate::AlarmMessage, _: std::time::Duration| {};
    game.play(schedule_message, TestTick::default(), tunnel_finder);
    for _ in 0..2 {
        let screen = game.current_host_screen();
        game.receive_message(
            host_id,
            IncomingMessage::Host(IncomingHostMessage::Next(screen)),
            schedule_message,
            TestTick::default(),
            tunnel_finder,
        );
    }
    game.receive_message(
        player_id,
        IncomingMessage::Player(IncomingPlayerMessage::IndexAnswer(0)),
        schedule_message,
        TestTick::default(),
        tunnel_finder,
    );

    game.receive_message(
        host_id,
        IncomingMessage::Host(IncomingHostMessage::RequestResponses),
        schedule_message,
        TestTick::default(),
        tunnel_finder,
    );

    let sent = host_tunnel.messages.lock().unwrap().clone();
    let responses = sent
        .iter()
        .find(|message| message.contains("PlayerResponses"))
        .expect("the host is told who answered");
    assert!(responses.contains("Ada"), "the answer is attributed: {responses}");

    // And a player who never answered is never listed.
    assert!(!responses.contains("Unknown"), "only real names: {responses}");
}

#[test]
fn finished_slides_reach_the_players_recap() {
    let fuiz = create_test_fuiz();
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, Options::default(), host_id, &test_settings());

    let host_tunnel = MockTunnel::new();
    let player_id = crate::watcher::Id::new();
    let player_tunnel = MockTunnel::new();
    let tunnel_finder = |id: crate::watcher::Id| {
        if id == host_id {
            Some(host_tunnel.clone())
        } else if id == player_id {
            Some(player_tunnel.clone())
        } else {
            None
        }
    };

    game.watchers
        .add_watcher(host_id, crate::watcher::Value::Host)
        .expect("host joins");
    game.watchers
        .add_watcher(player_id, crate::watcher::Value::Unassigned)
        .expect("player joins");
    game.assign_player_name(player_id, "Ada", test_now(), tunnel_finder)
        .expect("name is free");

    let schedule_message = |_: crate::AlarmMessage, _: std::time::Duration| {};
    let next = |game: &mut Game| {
        let screen = game.current_host_screen();
        game.receive_message(
            host_id,
            IncomingMessage::Host(IncomingHostMessage::Next(screen)),
            schedule_message,
            TestTick::default(),
            tunnel_finder,
        );
    };

    game.play(schedule_message, TestTick::default(), tunnel_finder);
    next(&mut game);
    next(&mut game);
    game.receive_message(
        player_id,
        IncomingMessage::Player(IncomingPlayerMessage::IndexAnswer(1)),
        schedule_message,
        TestTick::default(),
        tunnel_finder,
    );

    // Nothing reaches the recap while the slide is still on.
    let has_entry = || {
        player_tunnel
            .messages
            .lock()
            .unwrap()
            .iter()
            .any(|message| message.contains("RecapEntry"))
    };
    assert!(!has_entry());

    while matches!(game.state, State::Slide(_)) {
        next(&mut game);
    }

    let sent = player_tunnel.messages.lock().unwrap().clone();
    let entry = sent
        .iter()
        .find(|message| message.contains("RecapEntry"))
        .expect("the player is sent the finished slide");
    assert!(entry.contains(r#""number":1"#), "{entry}");
    assert!(entry.contains(r#""question":"Test Question""#), "{entry}");
    assert!(entry.contains(r#""answer":"Wrong Answer""#), "{entry}");
    assert!(entry.contains(r#""correct_answer":"Correct Answer""#), "{entry}");
    assert!(entry.contains(r#""verdict":"Incorrect""#), "{entry}");
    assert!(entry.contains(r#""points":0"#), "{entry}");

    // A reconnecting player is sent the whole recap again.
    player_tunnel.messages.lock().unwrap().clear();
    assert!(matches!(
        game.update_session(player_id, TestTick::default(), tunnel_finder),
        Reconnect::Reclaimed
    ));
    let sent = player_tunnel.messages.lock().unwrap().clone();
    let recap = sent
        .iter()
        .find(|message| message.contains(r#""Recap":["#))
        .expect("the reconnecting player is sent their recap");
    assert!(recap.contains(r#""answer":"Wrong Answer""#), "{recap}");
    assert!(
        recap.contains(r#""choices":[{"content":{"Text":"Correct Answer"},"correct":true}"#),
        "{recap}"
    );
}

/// Team options carry private fields, so build them the way a request does.
fn team_options(size: usize) -> Options {
    serde_json::from_str(&format!(
        r#"{{ "random_names": null, "show_answers": true, "no_leaderboard": false,
              "teams": {{ "size": {size}, "assign_random": true }}, "profanity": "Allow" }}"#
    ))
    .expect("team options deserialize")
}

/// The roster list is the only thing that tells the host who is on which
/// team while the game is running: the team display carries names alone,
/// and the summary's mapping does not arrive until the game is over. It is
/// also the only report of who has dropped, since a player leaving
/// mid-game raises no host-facing event.
#[test]
fn requested_rosters_name_members_and_flag_the_disconnected() {
    let fuiz = create_test_fuiz();
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, team_options(2), host_id, &test_settings());

    let host_tunnel = MockTunnel::new();
    let stayed = crate::watcher::Id::new();
    let dropped = crate::watcher::Id::new();

    // Everyone is present while the teams form.
    let all_present = |id: crate::watcher::Id| {
        if id == host_id {
            Some(host_tunnel.clone())
        } else if id == stayed || id == dropped {
            Some(MockTunnel::new())
        } else {
            None
        }
    };

    game.watchers
        .add_watcher(host_id, crate::watcher::Value::Host)
        .expect("host joins");
    for (id, name) in [(stayed, "Ada"), (dropped, "Grace")] {
        game.watchers
            .add_watcher(id, crate::watcher::Value::Unassigned)
            .expect("player joins");
        game.assign_player_name(id, name, test_now(), all_present)
            .expect("name is free");
    }

    let schedule_message = |_: crate::AlarmMessage, _: std::time::Duration| {};
    game.play(schedule_message, TestTick::default(), all_present);

    // One socket goes away. The roster keeps the player and reports it.
    let one_dropped = |id: crate::watcher::Id| {
        if id == dropped { None } else { all_present(id) }
    };

    game.receive_message(
        host_id,
        IncomingMessage::Host(IncomingHostMessage::RequestTeamRosters),
        schedule_message,
        TestTick::default(),
        one_dropped,
    );

    let sent = host_tunnel.messages.lock().unwrap().clone();
    let rosters = sent
        .iter()
        .find(|message| message.contains("TeamRosters"))
        .expect("the host is told who is on each team");

    assert!(rosters.contains("Ada"), "members are named: {rosters}");
    assert!(rosters.contains("Grace"), "a dropped member stays listed: {rosters}");
    assert!(
        rosters.contains(r#"{"name":"Grace","connected":false}"#),
        "the dropped member reads as disconnected: {rosters}"
    );
    assert!(
        rosters.contains(r#"{"name":"Ada","connected":true}"#),
        "the present member reads as connected: {rosters}"
    );
}

/// A team scores on its first answer, so a teammate who sees that answer in
/// their recap has to be told it was not theirs.
#[test]
fn a_teammates_recap_names_whose_answer_counted() {
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(create_test_fuiz(), team_options(2), host_id, &test_settings());
    let (host_tunnel, ada_tunnel, grace_tunnel) = (MockTunnel::new(), MockTunnel::new(), MockTunnel::new());
    let ada = crate::watcher::Id::new();
    let grace = crate::watcher::Id::new();
    let tunnel_finder = |id: crate::watcher::Id| {
        [(host_id, &host_tunnel), (ada, &ada_tunnel), (grace, &grace_tunnel)]
            .into_iter()
            .find(|(owner, _)| *owner == id)
            .map(|(_, tunnel)| tunnel.clone())
    };

    game.watchers
        .add_watcher(host_id, crate::watcher::Value::Host)
        .expect("host joins");
    for (id, name) in [(ada, "Ada"), (grace, "Grace")] {
        game.watchers
            .add_watcher(id, crate::watcher::Value::Unassigned)
            .expect("player joins");
        game.assign_player_name(id, name, test_now(), tunnel_finder)
            .expect("name is free");
    }

    let schedule_message = |_: crate::AlarmMessage, _: std::time::Duration| {};
    let next = |game: &mut Game| {
        let screen = game.current_host_screen();
        game.receive_message(
            host_id,
            IncomingMessage::Host(IncomingHostMessage::Next(screen)),
            schedule_message,
            TestTick::default(),
            tunnel_finder,
        );
    };
    game.play(schedule_message, TestTick::default(), tunnel_finder);
    while !matches!(game.state, State::Slide(_)) {
        next(&mut game);
    }
    next(&mut game);
    next(&mut game);
    game.receive_message(
        ada,
        IncomingMessage::Player(IncomingPlayerMessage::IndexAnswer(1)),
        schedule_message,
        TestTick::default(),
        tunnel_finder,
    );
    while matches!(game.state, State::Slide(_)) {
        next(&mut game);
    }

    let entry = |tunnel: &MockTunnel| {
        let sent = tunnel.messages.lock().unwrap().clone();
        sent.into_iter()
            .find(|message| message.contains("RecapEntry"))
            .expect("the player is sent the finished slide")
    };
    let own = entry(&ada_tunnel);
    assert!(!own.contains("answered_by"), "{own}");
    let teammate = entry(&grace_tunnel);
    assert!(
        teammate.contains(r#""answer":"Wrong Answer","answered_by":"Ada""#),
        "{teammate}"
    );
}

/// A game without teams still answers, so the host's screen renders an
/// empty list rather than waiting on a reply that never comes.
#[test]
fn requested_rosters_are_empty_without_teams() {
    let fuiz = create_test_fuiz();
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, Options::default(), host_id, &test_settings());

    let host_tunnel = MockTunnel::new();
    let tunnel_finder = |id: crate::watcher::Id| (id == host_id).then(|| host_tunnel.clone());

    game.watchers
        .add_watcher(host_id, crate::watcher::Value::Host)
        .expect("host joins");

    game.receive_message(
        host_id,
        IncomingMessage::Host(IncomingHostMessage::RequestTeamRosters),
        |_: crate::AlarmMessage, _: std::time::Duration| {},
        TestTick::default(),
        tunnel_finder,
    );

    let sent = host_tunnel.messages.lock().unwrap().clone();
    assert!(
        sent.iter().any(|message| message.contains(r#"{"TeamRosters":[]}"#)),
        "an empty list, not silence: {sent:?}"
    );
}

/// Rosters are host-only. A player asking gets nothing, including on the
/// socket path that answers the query without going through the log.
#[test]
fn players_cannot_request_rosters() {
    let fuiz = create_test_fuiz();
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, team_options(2), host_id, &test_settings());

    let player_id = crate::watcher::Id::new();
    let player_tunnel = MockTunnel::new();
    let tunnel_finder = |id: crate::watcher::Id| (id == player_id).then(|| player_tunnel.clone());

    game.watchers
        .add_watcher(host_id, crate::watcher::Value::Host)
        .expect("host joins");
    game.watchers
        .add_watcher(player_id, crate::watcher::Value::Unassigned)
        .expect("player joins");
    game.assign_player_name(player_id, "Ada", test_now(), tunnel_finder)
        .expect("name is free");

    game.receive_message(
        player_id,
        IncomingMessage::Host(IncomingHostMessage::RequestTeamRosters),
        |_: crate::AlarmMessage, _: std::time::Duration| {},
        TestTick::default(),
        tunnel_finder,
    );
    // The direct call the Durable Object makes, which skips the kind check
    // that `receive_message` performs.
    game.send_team_rosters(player_id, tunnel_finder);

    let sent = player_tunnel.messages.lock().unwrap().clone();
    assert!(
        !sent.iter().any(|message| message.contains("TeamRosters")),
        "a player never sees the rosters: {sent:?}"
    );
}

#[test]
fn test_game_kick_host_is_noop() {
    let fuiz = create_test_fuiz();
    let options = Options::default();
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    let host_tunnel = MockTunnel::new();
    let tunnel_finder = |id: crate::watcher::Id| {
        if id == host_id { Some(host_tunnel.clone()) } else { None }
    };

    game.kick_watcher(host_id, tunnel_finder);
    assert!(game.watchers.has_watcher(host_id));
}

#[test]
fn test_game_kick_non_host_player_only() {
    let fuiz = create_test_fuiz();
    let options = Options::default();
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    let player_id = crate::watcher::Id::new();
    let player_tunnel = MockTunnel::new();
    let tunnel_finder = |id: crate::watcher::Id| {
        if id == player_id {
            Some(player_tunnel.clone())
        } else {
            None
        }
    };

    // Players cannot kick anyone; `follows` rejects the Host message.
    assert!(
        game.add_unassigned(player_id, TestTick::default(), tunnel_finder)
            .is_ok()
    );
    let other = crate::watcher::Id::new();
    let other_finder = |_: crate::watcher::Id| Some(player_tunnel.clone());
    assert!(game.add_unassigned(other, TestTick::default(), other_finder).is_ok());
    assert!(
        game.assign_player_name(other, "Target", test_now(), other_finder)
            .is_ok()
    );

    let schedule_message = |_: crate::AlarmMessage, _: std::time::Duration| {};
    game.receive_message(
        player_id,
        IncomingMessage::Host(IncomingHostMessage::Kick("Target".to_owned())),
        schedule_message,
        TestTick::default(),
        tunnel_finder,
    );
    assert!(game.watchers.has_watcher(other));
}

#[test]
fn test_game_receive_message_nonexistent_watcher() {
    let fuiz = create_test_fuiz();
    let options = Options::default();
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    let nonexistent_id = crate::watcher::Id::new();
    let tunnel_finder = |_: crate::watcher::Id| None::<MockTunnel>;

    // Try to receive message from nonexistent watcher
    let msg = IncomingMessage::Host(IncomingHostMessage::Next(HostScreen::Lobby));
    let schedule_message = |_: crate::AlarmMessage, _: std::time::Duration| {};

    // Should not panic and should do nothing
    game.receive_message(
        nonexistent_id,
        msg,
        schedule_message,
        TestTick::default(),
        tunnel_finder,
    );
}

#[test]
fn test_game_name_assignment_with_random_names() {
    let fuiz = create_test_fuiz();
    let options = Options {
        random_names: Some(NameStyle::default()),
        ..Default::default()
    };
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    let unassigned_id = crate::watcher::Id::new();
    let tunnel = MockTunnel::new();
    let tunnel_finder = |id: crate::watcher::Id| {
        if id == unassigned_id {
            Some(tunnel.clone())
        } else {
            None
        }
    };

    // Add unassigned player - should automatically get a random name
    assert!(
        game.add_unassigned(unassigned_id, TestTick::default(), tunnel_finder)
            .is_ok()
    );

    // Should now be a player
    let watcher_value = game.watchers.get_watcher_value(unassigned_id);
    assert!(matches!(watcher_value, Some(crate::watcher::Value::Player(_))));
}

#[test]
fn test_game_name_assignment_error() {
    let fuiz = create_test_fuiz();
    let options = Options::default();
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    let player1 = crate::watcher::Id::new();
    let player2 = crate::watcher::Id::new();
    let tunnel = MockTunnel::new();
    let tunnel_finder = |id: crate::watcher::Id| {
        if id == player1 || id == player2 {
            Some(tunnel.clone())
        } else {
            None
        }
    };

    // Add two players
    assert!(game.add_unassigned(player1, TestTick::default(), tunnel_finder).is_ok());
    assert!(game.add_unassigned(player2, TestTick::default(), tunnel_finder).is_ok());

    // Assign same name to first player
    assert!(
        game.assign_player_name(player1, "SameName", test_now(), tunnel_finder)
            .is_ok()
    );

    // Try to assign same name to second player - should fail
    assert!(
        game.assign_player_name(player2, "SameName", test_now(), tunnel_finder)
            .is_err()
    );
}

#[test]
fn test_game_teammate_selection() {
    let fuiz = create_test_fuiz();
    let team_options = TeamOptions {
        size: 2,
        assign_random: false,
    };
    let options = Options {
        teams: Some(team_options),
        ..Default::default()
    };
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    let player1 = crate::watcher::Id::new();
    let player2 = crate::watcher::Id::new();
    let tunnel = MockTunnel::new();
    let tunnel_finder = |id: crate::watcher::Id| {
        if id == player1 || id == player2 {
            Some(tunnel.clone())
        } else {
            None
        }
    };

    // Add and name players
    assert!(game.add_unassigned(player1, TestTick::default(), tunnel_finder).is_ok());
    assert!(game.add_unassigned(player2, TestTick::default(), tunnel_finder).is_ok());
    assert!(
        game.assign_player_name(player1, "Player1", test_now(), tunnel_finder)
            .is_ok()
    );
    assert!(
        game.assign_player_name(player2, "Player2", test_now(), tunnel_finder)
            .is_ok()
    );

    // Send teammate selection message via search
    let teammate_msg = IncomingMessage::Player(IncomingPlayerMessage::SearchTeammate("Player2".to_string()));
    let schedule_message = |_: crate::AlarmMessage, _: std::time::Duration| {};

    game.receive_message(
        player1,
        teammate_msg,
        schedule_message,
        TestTick::default(),
        tunnel_finder,
    );

    // Verify preferences were set (implementation detail - would need team_manager access)
}

#[test]
fn test_game_leaderboard_state_transition() {
    let fuiz = create_test_fuiz();
    let options = Options::default(); // leaderboard enabled by default
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    let tunnel_finder = |_: crate::watcher::Id| None::<MockTunnel>;
    let schedule_message = |_: crate::AlarmMessage, _: std::time::Duration| {};

    // Start the game
    game.play(schedule_message, TestTick::default(), tunnel_finder);
    assert!(matches!(game.state, State::Slide(_)));

    // Finish the slide - should show leaderboard
    game.finish_slide(schedule_message, TestTick::default(), tunnel_finder);
    assert!(matches!(game.state, State::Leaderboard(_)));

    // Send next from host while in leaderboard state
    let next_msg = IncomingMessage::Host(IncomingHostMessage::Next(game.current_host_screen()));
    game.receive_message(host_id, next_msg, schedule_message, TestTick::default(), tunnel_finder);

    // Should be done (since only one slide in test fuiz)
    assert!(matches!(game.state, State::Done));
}

#[test]
fn test_game_no_leaderboard_option() {
    let fuiz = create_test_fuiz();
    let options = Options {
        no_leaderboard: true,
        ignore_speed: false,
        ..Default::default()
    };
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    let tunnel_finder = |_: crate::watcher::Id| None::<MockTunnel>;
    let schedule_message = |_: crate::AlarmMessage, _: std::time::Duration| {};

    // Start the game
    game.play(schedule_message, TestTick::default(), tunnel_finder);
    assert!(matches!(game.state, State::Slide(_)));

    // Finish the slide - should skip leaderboard and go to done
    game.finish_slide(schedule_message, TestTick::default(), tunnel_finder);
    assert!(matches!(game.state, State::Done));
}

#[test]
fn test_game_host_index_message() {
    let fuiz = create_test_fuiz();
    let options = Options::default();
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    let tunnel_finder = |_: crate::watcher::Id| None::<MockTunnel>;
    let schedule_message = |_: crate::AlarmMessage, _: std::time::Duration| {};

    // Start the game
    game.play(schedule_message, TestTick::default(), tunnel_finder);

    // Send index message from host (should be handled by slide state)
    let index_msg = IncomingMessage::Host(IncomingHostMessage::Index(0));
    game.receive_message(host_id, index_msg, schedule_message, TestTick::default(), tunnel_finder);
}

#[test]
fn test_game_update_session_host() {
    let fuiz = create_test_fuiz();
    let options = Options::default();
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    let tunnel = MockTunnel::new();
    let tunnel_finder = |id: crate::watcher::Id| {
        if id == host_id { Some(tunnel.clone()) } else { None }
    };

    // Update host session
    assert_eq!(
        game.update_session(host_id, TestTick::default(), tunnel_finder),
        Reconnect::Reclaimed
    );

    // Verify messages were sent (would check tunnel.messages in real test)
}

#[test]
fn test_game_update_session_player_with_team() {
    // Create a game with teams and manually add a team player
    let fuiz = create_test_fuiz();
    let team_options = TeamOptions {
        size: 2,
        assign_random: false,
    };
    let options = Options {
        teams: Some(team_options),
        ..Default::default()
    };
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    let player_id = crate::watcher::Id::new();
    let tunnel = MockTunnel::new();
    let tunnel_finder = |id: crate::watcher::Id| {
        if id == player_id { Some(tunnel.clone()) } else { None }
    };

    // Add player and assign name
    assert!(
        game.add_unassigned(player_id, TestTick::default(), tunnel_finder)
            .is_ok()
    );
    assert!(
        game.assign_player_name(player_id, "TestPlayer", test_now(), tunnel_finder)
            .is_ok()
    );

    // Update player session - should work with team manager
    assert_eq!(
        game.update_session(player_id, TestTick::default(), tunnel_finder),
        Reconnect::Reclaimed
    );
}

#[test]
fn test_game_update_session_locked_unassigned() {
    let fuiz = create_test_fuiz();
    let options = Options::default();
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    let unassigned_id = crate::watcher::Id::new();
    let tunnel = MockTunnel::new();
    let tunnel_finder = |id: crate::watcher::Id| {
        if id == unassigned_id {
            Some(tunnel.clone())
        } else {
            None
        }
    };

    // Join while open, then the host locks the game.
    assert!(
        game.add_unassigned(unassigned_id, TestTick::default(), tunnel_finder)
            .is_ok()
    );
    game.locked = true;

    // Reconnecting reclaims the existing watcher, who is still unnamed and
    // so is told they can't get in any more.
    assert_eq!(
        game.update_session(unassigned_id, TestTick::default(), tunnel_finder),
        Reconnect::Reclaimed
    );
    let sent = tunnel.messages.lock().unwrap().clone();
    assert!(sent.last().unwrap().contains(r#"{"CannotJoin":"Locked"}"#), "{sent:?}");
}

/// Everyone on a team hears who else is on it: as the teams are shown, when
/// they come back, and when somebody joins late.
#[test]
fn test_players_are_told_their_teammates() {
    let options = Options {
        teams: Some(TeamOptions {
            size: 4,
            assign_random: true,
        }),
        ..Default::default()
    };
    let mut game = Game::new(create_test_fuiz(), options, crate::watcher::Id::new(), &test_settings());

    let players = [(); 3].map(|()| (crate::watcher::Id::new(), MockTunnel::new()));
    let [(ann, ann_tunnel), (ben, ben_tunnel), (late, late_tunnel)] = &players;
    let tunnel_finder = |id: crate::watcher::Id| {
        players
            .iter()
            .find(|(player, _)| *player == id)
            .map(|(_, tunnel)| tunnel.clone())
    };
    let teammates = |tunnel: &MockTunnel| {
        tunnel
            .messages
            .lock()
            .unwrap()
            .drain(..)
            .filter(|message| message.contains("Teammates"))
            .collect::<Vec<_>>()
    };

    for (id, name) in [(*ann, "Ann"), (*ben, "Ben")] {
        assert!(game.add_unassigned(id, TestTick::default(), tunnel_finder).is_ok());
        assert!(game.assign_player_name(id, name, test_now(), tunnel_finder).is_ok());
    }
    assert_eq!(teammates(ann_tunnel), Vec::<String>::new());
    assert_eq!(teammates(ben_tunnel), Vec::<String>::new());

    game.play(|_, _| {}, TestTick::default(), tunnel_finder);
    assert_eq!(teammates(ann_tunnel), [r#"{"Game":{"Teammates":["Ben"]}}"#]);
    assert_eq!(teammates(ben_tunnel), [r#"{"Game":{"Teammates":["Ann"]}}"#]);

    let _ = game.update_session(*ann, TestTick::default(), tunnel_finder);
    assert_eq!(teammates(ann_tunnel), [r#"{"Game":{"Teammates":["Ben"]}}"#]);

    assert!(game.add_unassigned(*late, TestTick::default(), tunnel_finder).is_ok());
    assert!(
        game.assign_player_name(*late, "Late", test_now(), tunnel_finder)
            .is_ok()
    );
    for (tunnel, names) in [
        (ann_tunnel, ["Ben", "Late"]),
        (ben_tunnel, ["Ann", "Late"]),
        (late_tunnel, ["Ann", "Ben"]),
    ] {
        let told = teammates(tunnel);
        assert_eq!(told.len(), 1);
        for name in names {
            assert!(told[0].contains(name), "{told:?} misses {name}");
        }
    }
}

#[test]
fn test_game_state_message_team_display() {
    // Create a game in TeamDisplay state
    let fuiz = create_test_fuiz();
    let team_options = TeamOptions {
        size: 2,
        assign_random: false,
    };
    let options = Options {
        teams: Some(team_options),
        ..Default::default()
    };
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    // Set state to TeamDisplay
    game.state = State::TeamDisplay;

    let player_id = crate::watcher::Id::new();
    let tunnel_finder = |_: crate::watcher::Id| None::<MockTunnel>;

    // Test TeamDisplay state message for player
    let state_msg = game.state_message(test_now(), player_id, crate::watcher::ValueKind::Player, tunnel_finder);
    assert!(matches!(state_msg, crate::SyncMessage::Game(SyncMessage::FindTeam(_))));

    // Test TeamDisplay state message for host
    let state_msg = game.state_message(test_now(), host_id, crate::watcher::ValueKind::Host, tunnel_finder);
    assert!(matches!(
        state_msg,
        crate::SyncMessage::Game(SyncMessage::TeamDisplay(_))
    ));
}

#[test]
fn test_game_state_message_done_unassigned() {
    // Create game in Done state
    let fuiz = create_test_fuiz();
    let options = Options::default();
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    // Set state to Done
    game.state = State::Done;

    let unassigned_id = crate::watcher::Id::new();
    let tunnel_finder = |_: crate::watcher::Id| None::<MockTunnel>;

    let state_msg = game.state_message(
        test_now(),
        unassigned_id,
        crate::watcher::ValueKind::Unassigned,
        tunnel_finder,
    );
    assert!(matches!(state_msg, crate::SyncMessage::Game(SyncMessage::NotAllowed)));
}

#[test]
fn test_game_receive_message_done_state() {
    // Create game in Done state
    let fuiz = create_test_fuiz();
    let options = Options::default();
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    // Set state to Done
    game.state = State::Done;

    let tunnel_finder = |_: crate::watcher::Id| None::<MockTunnel>;
    let schedule_message = |_: crate::AlarmMessage, _: std::time::Duration| {};

    // Send Next message in Done state - should call mark_as_done
    let next_msg = IncomingMessage::Host(IncomingHostMessage::Next(game.current_host_screen()));
    game.receive_message(host_id, next_msg, schedule_message, TestTick::default(), tunnel_finder);

    // State should still be Done but mark_as_done was called
    assert!(matches!(game.state, State::Done));
}

#[test]
fn test_game_receive_alarm_mismatched_slide() {
    let fuiz = create_test_fuiz();
    let options = Options::default();
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    // Start game to get to a slide
    let tunnel_finder = |_: crate::watcher::Id| None::<MockTunnel>;
    let schedule_message = |_: crate::AlarmMessage, _: std::time::Duration| {};
    game.play(schedule_message, TestTick::default(), tunnel_finder);

    // Send alarm for wrong slide index - should be ignored
    let alarm = crate::AlarmMessage::MultipleChoice(crate::slides::multiple_choice::AlarmMessage {
        index: 999, // Wrong index
        to: crate::slides::multiple_choice::Phase::Question,
    });

    game.receive_alarm(&alarm, schedule_message, TestTick::default(), tunnel_finder);

    // State should not change (still in slide 0, not 999)
    assert!(matches!(game.state, State::Slide(_)));
}

#[test]
fn test_stale_host_next_is_ignored() {
    // A second "Next" carrying the screen the host saw before the first
    // click took effect must not advance the slide a second time.
    let fuiz = create_test_fuiz();
    let options = Options::default();
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    let tunnel_finder = |_: crate::watcher::Id| None::<MockTunnel>;
    let schedule_message = |_: crate::AlarmMessage, _: std::time::Duration| {};

    game.play(schedule_message, TestTick::default(), tunnel_finder);
    let stale_screen = game.current_host_screen();

    // First Next (matching the live screen) advances the phase.
    game.receive_message(
        host_id,
        IncomingMessage::Host(IncomingHostMessage::Next(stale_screen)),
        schedule_message,
        TestTick::default(),
        tunnel_finder,
    );
    let advanced_screen = game.current_host_screen();
    assert_ne!(stale_screen, advanced_screen);

    // Second Next carrying the now-stale screen is ignored.
    game.receive_message(
        host_id,
        IncomingMessage::Host(IncomingHostMessage::Next(stale_screen)),
        schedule_message,
        TestTick::default(),
        tunnel_finder,
    );
    assert_eq!(game.current_host_screen(), advanced_screen);
}

#[test]
fn test_slide_starts_on_announcement_phase() {
    use crate::slides::multiple_choice::Phase;

    let fuiz = create_test_fuiz();
    let options = Options::default();
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    let tunnel_finder = |_: crate::watcher::Id| None::<MockTunnel>;
    let schedule_message = |_: crate::AlarmMessage, _: std::time::Duration| {};

    // Playing a slide starts on the announcement (`Unstarted`), not the question.
    game.play(schedule_message, TestTick::default(), tunnel_finder);
    assert!(matches!(
        game.current_host_screen(),
        HostScreen::Slide(SlidePosition::MultipleChoice {
            index: 0,
            phase: Phase::Unstarted,
        })
    ));

    // Advancing reveals the question.
    let screen = game.current_host_screen();
    game.receive_message(
        host_id,
        IncomingMessage::Host(IncomingHostMessage::Next(screen)),
        schedule_message,
        TestTick::default(),
        tunnel_finder,
    );
    assert!(matches!(
        game.current_host_screen(),
        HostScreen::Slide(SlidePosition::MultipleChoice {
            phase: Phase::Question,
            ..
        })
    ));
}

#[test]
fn test_game_empty_fuiz() {
    // Test game with no slides
    let empty_fuiz_json = r#"{
        "title": "Empty Quiz",
        "slides": []
    }"#;
    let fuiz: crate::Fuiz = serde_json::from_str(empty_fuiz_json).unwrap();

    let options = Options::default();
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    let tunnel_finder = |_: crate::watcher::Id| None::<MockTunnel>;
    let schedule_message = |_: crate::AlarmMessage, _: std::time::Duration| {};

    // Play should immediately go to Done state since no slides
    game.play(schedule_message, TestTick::default(), tunnel_finder);
    assert!(matches!(game.state, State::Done));
}

#[test]
fn test_update_message_serialization() {
    // Test various UpdateMessage variants
    let id_assign = UpdateMessage::IdAssign(crate::watcher::Id::new().into());
    let json = serde_json::to_string(&id_assign).unwrap();
    assert!(json.contains("IdAssign"));

    let name_choose = UpdateMessage::NameChoose;
    let json = serde_json::to_string(&name_choose).unwrap();
    assert!(json.contains("NameChoose"));

    let name_assign = UpdateMessage::NameAssign("TestName");
    let json = serde_json::to_string(&name_assign).unwrap();
    assert!(json.contains("TestName"));

    let find_team = UpdateMessage::FindTeam("TeamName");
    let json = serde_json::to_string(&find_team).unwrap();
    assert!(json.contains("TeamName"));
}

#[test]
fn test_sync_message_serialization() {
    // Test various SyncMessage variants
    let metainfo_host = SyncMessage::Metainfo(MetainfoMessage::Host {
        locked: true,
        teams: false,
        auto_advance: AutoAdvanceStatus {
            running: false,
            next: None,
        },
    });
    let json = serde_json::to_string(&metainfo_host).unwrap();
    assert!(json.contains("locked"));
    assert!(json.contains("true"));

    let metainfo_player = SyncMessage::Metainfo(MetainfoMessage::Player {
        score: 100,
        show_answers: true,
    });
    let json = serde_json::to_string(&metainfo_player).unwrap();
    assert!(json.contains("100"));
    assert!(json.contains("show_answers"));

    let not_allowed = SyncMessage::NotAllowed;
    let json = serde_json::to_string(&not_allowed).unwrap();
    assert!(json.contains("NotAllowed"));
}

#[test]
fn test_summary_message_serialization() {
    let fuiz = create_test_fuiz();
    let player_summary = SummaryMessage::Player {
        score: None,
        points: vec![100, 200],
        config: &fuiz,
    };
    let json = serde_json::to_string(&player_summary).unwrap();
    assert!(json.contains("Player"));
    assert!(json.contains("points"));

    let options = Options::default();
    let host_summary = SummaryMessage::Host {
        stats: vec![(5, 10), (3, 8)],
        player_count: 15,
        results: vec![],
        team_mapping: vec![],
        config: &fuiz,
        options: &options,
    };
    let json = serde_json::to_string(&host_summary).unwrap();
    assert!(json.contains("Host"));
    assert!(json.contains("stats"));
    assert!(json.contains("player_count"));
}

#[test]
fn test_game_with_show_answers_option() {
    let fuiz = create_test_fuiz();
    let options = Options {
        show_answers: true,
        ..Default::default()
    };
    let host_id = crate::watcher::Id::new();
    let game = Game::new(fuiz, options, host_id, &test_settings());

    assert!(game.options.show_answers);

    // Test that show_answers is reflected in metadata
    let player_id = crate::watcher::Id::new();
    let tunnel = MockTunnel::new();
    let tunnel_finder = |id: crate::watcher::Id| {
        if id == player_id { Some(tunnel.clone()) } else { None }
    };

    // This would send metadata with show_answers: true
    game.update_player_with_options(player_id, tunnel_finder);
}

#[test]
fn test_player_message_types() {
    // Test different player message types can be constructed
    let _string_answer = IncomingMessage::Player(IncomingPlayerMessage::StringAnswer("answer".to_string()));
    let _array_answer = IncomingMessage::Player(IncomingPlayerMessage::StringArrayAnswer(vec![
        "a".to_string(),
        "b".to_string(),
    ]));
    // Just verify they can be constructed
}

#[test]
fn test_game_play_with_team_formation() {
    let fuiz = create_test_fuiz();
    let team_options = TeamOptions {
        size: 2,
        assign_random: false,
    };
    let options = Options {
        teams: Some(team_options),
        ..Default::default()
    };
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    let player1 = crate::watcher::Id::new();
    let player2 = crate::watcher::Id::new();
    let tunnel = MockTunnel::new();
    let tunnel_finder = |id: crate::watcher::Id| {
        if id == player1 || id == player2 {
            Some(tunnel.clone())
        } else {
            None
        }
    };

    // Add players and assign names
    assert!(game.add_unassigned(player1, TestTick::default(), tunnel_finder).is_ok());
    assert!(game.add_unassigned(player2, TestTick::default(), tunnel_finder).is_ok());
    assert!(
        game.assign_player_name(player1, "Player1", test_now(), tunnel_finder)
            .is_ok()
    );
    assert!(
        game.assign_player_name(player2, "Player2", test_now(), tunnel_finder)
            .is_ok()
    );

    let schedule_message = |_: crate::AlarmMessage, _: std::time::Duration| {};

    // First play call should transition to TeamDisplay
    game.play(schedule_message, TestTick::default(), tunnel_finder);
    assert!(matches!(game.state, State::TeamDisplay));

    // Second play call should start the actual game
    game.play(schedule_message, TestTick::default(), tunnel_finder);
    assert!(matches!(game.state, State::Slide(_)));
}

#[test]
fn test_game_announce_summary() {
    let fuiz = create_test_fuiz();
    let options = Options::default();
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    let player_id = crate::watcher::Id::new();
    let tunnel = MockTunnel::new();
    let tunnel_finder = |id: crate::watcher::Id| {
        if id == host_id || id == player_id {
            Some(tunnel.clone())
        } else {
            None
        }
    };

    // Add a player
    assert!(
        game.add_unassigned(player_id, TestTick::default(), tunnel_finder)
            .is_ok()
    );
    assert!(
        game.assign_player_name(player_id, "TestPlayer", test_now(), tunnel_finder)
            .is_ok()
    );

    // Call announce_summary directly
    game.announce_summary(tunnel_finder);

    assert!(matches!(game.state, State::Done));
}

#[test]
fn test_game_announce_summary_no_leaderboard() {
    let fuiz = create_test_fuiz();
    let options = Options {
        no_leaderboard: true,
        ignore_speed: false,
        ..Default::default()
    };
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    let player_id = crate::watcher::Id::new();
    let tunnel = MockTunnel::new();
    let tunnel_finder = |id: crate::watcher::Id| {
        if id == host_id || id == player_id {
            Some(tunnel.clone())
        } else {
            None
        }
    };

    // Add a player
    assert!(
        game.add_unassigned(player_id, TestTick::default(), tunnel_finder)
            .is_ok()
    );
    assert!(
        game.assign_player_name(player_id, "TestPlayer", test_now(), tunnel_finder)
            .is_ok()
    );

    // Call announce_summary with no_leaderboard option
    game.announce_summary(tunnel_finder);

    assert!(matches!(game.state, State::Done));
}

#[test]
fn test_game_finish_slide_multiple_slides() {
    // Create a fuiz with multiple slides
    let multi_slide_fuiz_json = r#"{
        "title": "Multi Slide Quiz",
        "slides": [
            {
                "MultipleChoice": {
                    "title": "Question 1",
                    "media": null,
                    "introduce_question": 5000000000,
                    "time_limit": 30000000000,
                    "points_awarded": 1000,
                    "answers": [
                        {
                            "correct": true,
                            "content": {
                                "Text": "Correct Answer 1"
                            }
                        }
                    ]
                }
            },
            {
                "MultipleChoice": {
                    "title": "Question 2",
                    "media": null,
                    "introduce_question": 5000000000,
                    "time_limit": 30000000000,
                    "points_awarded": 1000,
                    "answers": [
                        {
                            "correct": true,
                            "content": {
                                "Text": "Correct Answer 2"
                            }
                        }
                    ]
                }
            }
        ]
    }"#;

    let fuiz: crate::Fuiz = serde_json::from_str(multi_slide_fuiz_json).unwrap();
    let options = Options {
        no_leaderboard: true, // Skip leaderboard to test direct slide transition
        ..Default::default()
    };
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    let tunnel_finder = |_: crate::watcher::Id| None::<MockTunnel>;
    let schedule_message = |_: crate::AlarmMessage, _: std::time::Duration| {};

    // Start the game
    game.play(schedule_message, TestTick::default(), tunnel_finder);
    assert!(matches!(game.state, State::Slide(_)));

    // Finish first slide - should go to second slide
    game.finish_slide(schedule_message, TestTick::default(), tunnel_finder);
    assert!(matches!(game.state, State::Slide(_)));

    // Finish second slide - should be done
    game.finish_slide(schedule_message, TestTick::default(), tunnel_finder);
    assert!(matches!(game.state, State::Done));
}

#[test]
fn test_game_leaderboard_state_next_message() {
    // Create a fuiz with multiple slides to test leaderboard -> next slide transition
    let multi_slide_fuiz_json = r#"{
        "title": "Multi Slide Quiz",
        "slides": [
            {
                "MultipleChoice": {
                    "title": "Question 1",
                    "media": null,
                    "introduce_question": 5000000000,
                    "time_limit": 30000000000,
                    "points_awarded": 1000,
                    "answers": [
                        {
                            "correct": true,
                            "content": {
                                "Text": "Correct Answer 1"
                            }
                        }
                    ]
                }
            },
            {
                "MultipleChoice": {
                    "title": "Question 2",
                    "media": null,
                    "introduce_question": 5000000000,
                    "time_limit": 30000000000,
                    "points_awarded": 1000,
                    "answers": [
                        {
                            "correct": true,
                            "content": {
                                "Text": "Correct Answer 2"
                            }
                        }
                    ]
                }
            }
        ]
    }"#;

    let fuiz: crate::Fuiz = serde_json::from_str(multi_slide_fuiz_json).unwrap();
    let options = Options::default(); // Leaderboard enabled
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    let tunnel_finder = |_: crate::watcher::Id| None::<MockTunnel>;
    let schedule_message = |_: crate::AlarmMessage, _: std::time::Duration| {};

    // Start the game
    game.play(schedule_message, TestTick::default(), tunnel_finder);
    assert!(matches!(game.state, State::Slide(_)));

    // Finish first slide - should show leaderboard
    game.finish_slide(schedule_message, TestTick::default(), tunnel_finder);
    assert!(matches!(game.state, State::Leaderboard(0)));

    // Send next from host - should advance to slide 1
    let next_msg = IncomingMessage::Host(IncomingHostMessage::Next(game.current_host_screen()));
    game.receive_message(host_id, next_msg, schedule_message, TestTick::default(), tunnel_finder);
    assert!(matches!(game.state, State::Slide(_)));

    // Finish second slide - should show leaderboard again
    game.finish_slide(schedule_message, TestTick::default(), tunnel_finder);
    assert!(matches!(game.state, State::Leaderboard(1)));

    // Send next from host - should be done (no more slides)
    let next_msg = IncomingMessage::Host(IncomingHostMessage::Next(game.current_host_screen()));
    game.receive_message(host_id, next_msg, schedule_message, TestTick::default(), tunnel_finder);
    assert!(matches!(game.state, State::Done));
}

#[test]
fn test_game_receive_message_name_request_locked() {
    let fuiz = create_test_fuiz();
    let options = Options::default();
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    let unassigned_id = crate::watcher::Id::new();
    let tunnel = MockTunnel::new();
    let tunnel_finder = |id: crate::watcher::Id| {
        if id == unassigned_id {
            Some(tunnel.clone())
        } else {
            None
        }
    };

    // Add unassigned player and lock the game
    assert!(
        game.add_unassigned(unassigned_id, TestTick::default(), tunnel_finder)
            .is_ok()
    );
    game.locked = true;

    let schedule_message = |_: crate::AlarmMessage, _: std::time::Duration| {};

    // Asking for a name now is refused, not left unanswered.
    let name_msg = IncomingMessage::Unassigned(IncomingUnassignedMessage::NameRequest("TestName".to_string()));
    game.receive_message(
        unassigned_id,
        name_msg,
        schedule_message,
        TestTick::default(),
        tunnel_finder,
    );

    let sent = tunnel.messages.lock().unwrap().clone();
    assert!(sent.last().unwrap().contains(r#"{"CannotJoin":"Locked"}"#), "{sent:?}");

    // Should still be unassigned
    let watcher_value = game.watchers.get_watcher_value(unassigned_id);
    assert!(matches!(watcher_value, Some(crate::watcher::Value::Unassigned)));
}

#[test]
fn test_game_receive_message_name_request_with_random_names() {
    let fuiz = create_test_fuiz();
    let options = Options {
        random_names: Some(NameStyle::default()),
        ..Default::default()
    };
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    let unassigned_id = crate::watcher::Id::new();
    let tunnel = MockTunnel::new();
    let tunnel_finder = |id: crate::watcher::Id| {
        if id == unassigned_id {
            Some(tunnel.clone())
        } else {
            None
        }
    };

    // Add unassigned player
    assert!(
        game.add_unassigned(unassigned_id, TestTick::default(), tunnel_finder)
            .is_ok()
    );

    let schedule_message = |_: crate::AlarmMessage, _: std::time::Duration| {};

    // Try to send name request when random names are enabled - should be ignored
    let name_msg = IncomingMessage::Unassigned(IncomingUnassignedMessage::NameRequest("TestName".to_string()));
    game.receive_message(
        unassigned_id,
        name_msg,
        schedule_message,
        TestTick::default(),
        tunnel_finder,
    );

    // Should already be a player due to random name assignment in add_unassigned
    let watcher_value = game.watchers.get_watcher_value(unassigned_id);
    assert!(matches!(watcher_value, Some(crate::watcher::Value::Player(_))));
}

#[test]
fn test_game_receive_message_name_assignment_error() {
    let fuiz = create_test_fuiz();
    let options = Options::default();
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    let player1 = crate::watcher::Id::new();
    let player2 = crate::watcher::Id::new();
    let tunnel = MockTunnel::new();
    let tunnel_finder = |id: crate::watcher::Id| {
        if id == player1 || id == player2 {
            Some(tunnel.clone())
        } else {
            None
        }
    };

    // Add two unassigned players
    assert!(game.add_unassigned(player1, TestTick::default(), tunnel_finder).is_ok());
    assert!(game.add_unassigned(player2, TestTick::default(), tunnel_finder).is_ok());

    let schedule_message = |_: crate::AlarmMessage, _: std::time::Duration| {};

    // First player takes a name
    let name_msg1 = IncomingMessage::Unassigned(IncomingUnassignedMessage::NameRequest("SameName".to_string()));
    game.receive_message(player1, name_msg1, schedule_message, TestTick::default(), tunnel_finder);

    // Second player tries to take the same name - should get error message
    let name_msg2 = IncomingMessage::Unassigned(IncomingUnassignedMessage::NameRequest("SameName".to_string()));
    game.receive_message(player2, name_msg2, schedule_message, TestTick::default(), tunnel_finder);

    // Second player should still be unassigned
    let watcher_value = game.watchers.get_watcher_value(player2);
    assert!(matches!(watcher_value, Some(crate::watcher::Value::Unassigned)));
}

#[test]
fn test_game_state_message_waiting_screen_with_team_selection() {
    let fuiz = create_test_fuiz();
    let team_options = TeamOptions {
        size: 2,
        assign_random: false, // Non-random assignment
    };
    let options = Options {
        teams: Some(team_options),
        ..Default::default()
    };
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    let player1 = crate::watcher::Id::new();
    let player2 = crate::watcher::Id::new();
    let tunnel = MockTunnel::new();
    let tunnel_finder = |id: crate::watcher::Id| {
        if id == player1 || id == player2 {
            Some(tunnel.clone())
        } else {
            None
        }
    };

    // Add players
    assert!(game.add_unassigned(player1, TestTick::default(), tunnel_finder).is_ok());
    assert!(game.add_unassigned(player2, TestTick::default(), tunnel_finder).is_ok());
    assert!(
        game.assign_player_name(player1, "Player1", test_now(), tunnel_finder)
            .is_ok()
    );
    assert!(
        game.assign_player_name(player2, "Player2", test_now(), tunnel_finder)
            .is_ok()
    );

    // Should return teammate selection message for players in waiting screen with non-random teams
    let state_msg = game.state_message(test_now(), player1, crate::watcher::ValueKind::Player, tunnel_finder);
    assert!(matches!(
        state_msg,
        crate::SyncMessage::Game(SyncMessage::TeammatePicker { .. })
    ));
}

#[test]
fn test_game_state_message_leaderboard_host() {
    let fuiz = create_test_fuiz();
    let options = Options::default();
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    // Set to leaderboard state
    game.state = State::Leaderboard(0);

    let tunnel_finder = |_: crate::watcher::Id| None::<MockTunnel>;

    let state_msg = game.state_message(test_now(), host_id, crate::watcher::ValueKind::Host, tunnel_finder);
    assert!(matches!(
        state_msg,
        crate::SyncMessage::Game(SyncMessage::Leaderboard { .. })
    ));
}

#[test]
fn test_game_state_message_leaderboard_unassigned() {
    let fuiz = create_test_fuiz();
    let options = Options::default();
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    // Set to leaderboard state
    game.state = State::Leaderboard(0);

    let unassigned_id = crate::watcher::Id::new();
    let tunnel_finder = |_: crate::watcher::Id| None::<MockTunnel>;

    let state_msg = game.state_message(
        test_now(),
        unassigned_id,
        crate::watcher::ValueKind::Unassigned,
        tunnel_finder,
    );
    assert!(matches!(
        state_msg,
        crate::SyncMessage::Game(SyncMessage::Leaderboard { .. })
    ));
}

#[test]
fn test_game_state_message_done_host() {
    let fuiz = create_test_fuiz();
    let options = Options::default();
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    // Set to done state
    game.state = State::Done;

    let tunnel_finder = |_: crate::watcher::Id| None::<MockTunnel>;

    let state_msg = game.state_message(test_now(), host_id, crate::watcher::ValueKind::Host, tunnel_finder);
    assert!(matches!(
        state_msg,
        crate::SyncMessage::Game(SyncMessage::Summary(SummaryMessage::Host { .. }))
    ));
}

#[test]
fn test_game_state_message_done_player_no_leaderboard() {
    let fuiz = create_test_fuiz();
    let options = Options {
        no_leaderboard: true,
        ignore_speed: false,
        ..Default::default()
    };
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    // Set to done state
    game.state = State::Done;

    let player_id = crate::watcher::Id::new();
    let tunnel_finder = |_: crate::watcher::Id| None::<MockTunnel>;

    let state_msg = game.state_message(test_now(), player_id, crate::watcher::ValueKind::Player, tunnel_finder);
    // Should have None score when no_leaderboard is true
    if let crate::SyncMessage::Game(SyncMessage::Summary(SummaryMessage::Player { score, .. })) = state_msg {
        assert!(score.is_none());
    } else {
        panic!("Expected Player summary message");
    }
}

#[test]
fn test_game_update_session_nonexistent_watcher() {
    let fuiz = create_test_fuiz();
    let options = Options::default();
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    let nonexistent_id = crate::watcher::Id::new();
    let tunnel_finder = |_: crate::watcher::Id| None::<MockTunnel>;

    // A nonexistent watcher reports NotFound rather than silently no-opping.
    assert_eq!(
        game.update_session(nonexistent_id, TestTick::default(), tunnel_finder),
        Reconnect::NotFound
    );
}

#[test]
fn test_game_update_player_with_name_empty_name() {
    let fuiz = create_test_fuiz();
    let options = Options::default();
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    let player_id = crate::watcher::Id::new();
    let tunnel = MockTunnel::new();
    let tunnel_finder = |id: crate::watcher::Id| {
        if id == player_id { Some(tunnel.clone()) } else { None }
    };

    // Add as unassigned first
    assert!(
        game.add_unassigned(player_id, TestTick::default(), tunnel_finder)
            .is_ok()
    );

    // Update with empty name - should not announce to others
    game.update_player_with_name(player_id, "", test_now(), tunnel_finder);
}

#[test]
fn test_game_update_player_with_name_team_random_assignment() {
    let fuiz = create_test_fuiz();
    let team_options = TeamOptions {
        size: 2,
        assign_random: true, // Random assignment
    };
    let options = Options {
        teams: Some(team_options),
        ..Default::default()
    };
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    let player_id = crate::watcher::Id::new();
    let tunnel = MockTunnel::new();
    let tunnel_finder = |id: crate::watcher::Id| {
        if id == player_id { Some(tunnel.clone()) } else { None }
    };

    // Add as unassigned first
    assert!(
        game.add_unassigned(player_id, TestTick::default(), tunnel_finder)
            .is_ok()
    );

    // Update with name - should not announce teammate selection messages for random assignment
    game.update_player_with_name(player_id, "TestPlayer", test_now(), tunnel_finder);
}

#[test]
fn test_ghost_message_follows() {
    let ghost_msg = IncomingMessage::Ghost(IncomingGhostMessage::DemandId);
    // Ghost messages don't have a specific follows implementation in the current code
    // This test ensures the enum variants exist and can be constructed
    assert!(matches!(ghost_msg, IncomingMessage::Ghost(_)));

    let claim_msg = IncomingMessage::Ghost(IncomingGhostMessage::ClaimId(crate::watcher::Id::new().into()));
    assert!(matches!(claim_msg, IncomingMessage::Ghost(_)));
}

#[test]
fn test_search_teammate_exact_match_selects() {
    let fuiz = create_test_fuiz();
    let team_options = TeamOptions {
        size: 3,
        assign_random: false,
    };
    let options = Options {
        teams: Some(team_options),
        ..Default::default()
    };
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    let player1 = crate::watcher::Id::new();
    let player2 = crate::watcher::Id::new();
    let tunnel = MockTunnel::new();
    let tunnel_finder = |id: crate::watcher::Id| {
        if id == player1 || id == player2 {
            Some(tunnel.clone())
        } else {
            None
        }
    };
    let schedule_message = |_: crate::AlarmMessage, _: std::time::Duration| {};

    assert!(game.add_unassigned(player1, TestTick::default(), tunnel_finder).is_ok());
    assert!(game.add_unassigned(player2, TestTick::default(), tunnel_finder).is_ok());
    assert!(
        game.assign_player_name(player1, "Player1", test_now(), tunnel_finder)
            .is_ok()
    );
    assert!(
        game.assign_player_name(player2, "Player2", test_now(), tunnel_finder)
            .is_ok()
    );

    game.receive_message(
        player1,
        IncomingMessage::Player(IncomingPlayerMessage::SearchTeammate("Player2".to_string())),
        schedule_message,
        TestTick::default(),
        tunnel_finder,
    );

    let team_manager = game.team_manager.as_ref().expect("team manager configured");
    assert!(team_manager.has_preference(player1, player2));
}

#[test]
fn test_incoming_host_message_index() {
    let index_msg = IncomingHostMessage::Index(5);
    assert!(matches!(index_msg, IncomingHostMessage::Index(5)));

    let lock_msg = IncomingHostMessage::Lock(true);
    assert!(matches!(lock_msg, IncomingHostMessage::Lock(true)));
}

#[cfg(feature = "serializable")]
#[test]
fn test_game_serialization() {
    let fuiz = create_test_fuiz();
    let options = Options::default();
    let host_id = crate::watcher::Id::new();
    let game = Game::new(fuiz, options, host_id, &test_settings());

    // Test that Game can be serialized (since it derives Serialize)
    let json = serde_json::to_string(&game).unwrap();
    assert!(json.contains("fuiz_config"));
    assert!(json.contains("watchers"));
    assert!(json.contains("state"));

    // Test that Game can be deserialized
    let deserialized: Game = serde_json::from_str(&json).unwrap();
    assert!(matches!(deserialized.state, State::WaitingScreen));
}

#[test]
fn test_team_options_with_invalid_size() {
    use garde::Validate;

    let invalid_large = TeamOptions {
        size: 10, // Above max of 5
        assign_random: false,
    };
    assert!(invalid_large.validate_with(&test_settings()).is_err());
}

#[test]
fn test_game_options_validation() {
    use garde::Validate;

    let valid_options = Options {
        random_names: Some(NameStyle::default()),
        show_answers: true,
        no_leaderboard: false,
        ignore_speed: false,
        teams: Some(TeamOptions {
            size: 3,
            assign_random: true,
        }),
        profanity: Profanity::Censor,
        auto_advance: AutoAdvance::default(),
        presentation: Presentation::default(),
    };
    assert!(valid_options.validate_with(&test_settings()).is_ok());

    let invalid_options = Options {
        random_names: Some(NameStyle::default()),
        show_answers: true,
        no_leaderboard: false,
        ignore_speed: false,
        teams: Some(TeamOptions {
            size: 0, // Invalid
            assign_random: true,
        }),
        profanity: Profanity::Censor,
        auto_advance: AutoAdvance::default(),
        presentation: Presentation::default(),
    };
    assert!(invalid_options.validate_with(&test_settings()).is_err());
}

#[test]
fn test_game_waiting_screen_names_with_players() {
    let fuiz = create_test_fuiz();
    let options = Options::default();
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    let player1 = crate::watcher::Id::new();
    let player2 = crate::watcher::Id::new();
    let tunnel = MockTunnel::new();
    let tunnel_finder = |id: crate::watcher::Id| {
        if id == player1 || id == player2 {
            Some(tunnel.clone())
        } else {
            None
        }
    };

    // Add players with names to test the actual filtering logic
    assert!(game.add_unassigned(player1, TestTick::default(), tunnel_finder).is_ok());
    assert!(game.add_unassigned(player2, TestTick::default(), tunnel_finder).is_ok());
    assert!(
        game.assign_player_name(player1, "Player1", test_now(), tunnel_finder)
            .is_ok()
    );
    assert!(
        game.assign_player_name(player2, "Player2", test_now(), tunnel_finder)
            .is_ok()
    );

    let names = game.waiting_screen_names(tunnel_finder);
    assert_eq!(names.len(), 2);
    assert!(names.contains(&"Player1"));
    assert!(names.contains(&"Player2"));
}

#[test]
fn test_game_leaderboard_message() {
    let fuiz = create_test_fuiz();
    let options = Options::default();
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    let player_id = crate::watcher::Id::new();
    let tunnel = MockTunnel::new();
    let tunnel_finder = |id: crate::watcher::Id| {
        if id == player_id { Some(tunnel.clone()) } else { None }
    };

    // Add a player
    assert!(
        game.add_unassigned(player_id, TestTick::default(), tunnel_finder)
            .is_ok()
    );
    assert!(
        game.assign_player_name(player_id, "TestPlayer", test_now(), tunnel_finder)
            .is_ok()
    );

    // Test leaderboard_message function
    let leaderboard_msg = game.leaderboard_message();
    assert_eq!(leaderboard_msg.current, [] as [(&str, u64); 0]); // No scores yet
    assert_eq!(leaderboard_msg.prior, [] as [(&str, u64); 0]);
}

#[test]
fn test_game_receive_alarm_valid_slide() {
    let fuiz = create_test_fuiz();
    let options = Options::default();
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    let tunnel_finder = |_: crate::watcher::Id| None::<MockTunnel>;
    let schedule_message = |_: crate::AlarmMessage, _: std::time::Duration| {};

    // Start the game to get to slide 0
    game.play(schedule_message, TestTick::default(), tunnel_finder);

    // Send alarm for correct slide index
    let alarm = crate::AlarmMessage::MultipleChoice(crate::slides::multiple_choice::AlarmMessage {
        index: 0, // Correct index
        to: crate::slides::multiple_choice::Phase::Question,
    });

    // Should handle the alarm for the current slide
    game.receive_alarm(&alarm, schedule_message, TestTick::default(), tunnel_finder);
}

#[test]
fn test_game_receive_alarm_non_slide_state() {
    let fuiz = create_test_fuiz();
    let options = Options::default();
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    // Keep game in WaitingScreen state
    let tunnel_finder = |_: crate::watcher::Id| None::<MockTunnel>;
    let schedule_message = |_: crate::AlarmMessage, _: std::time::Duration| {};

    // Send alarm while not in slide state - should be ignored
    let alarm = crate::AlarmMessage::MultipleChoice(crate::slides::multiple_choice::AlarmMessage {
        index: 0,
        to: crate::slides::multiple_choice::Phase::Question,
    });

    game.receive_alarm(&alarm, schedule_message, TestTick::default(), tunnel_finder);
    // Should remain in WaitingScreen
    assert!(matches!(game.state, State::WaitingScreen));
}

#[test]
fn test_game_state_message_slide_state() {
    let fuiz = create_test_fuiz();
    let options = Options::default();
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    let player_id = crate::watcher::Id::new();
    let tunnel_finder = |_: crate::watcher::Id| None::<MockTunnel>;
    let schedule_message = |_: crate::AlarmMessage, _: std::time::Duration| {};

    // Start the game to get to slide state
    game.play(schedule_message, TestTick::default(), tunnel_finder);

    // Test state message for slide state
    let state_msg = game.state_message(test_now(), player_id, crate::watcher::ValueKind::Player, tunnel_finder);
    // The message will be one of the slide-specific sync messages of whichever kind it is
    assert!(matches!(state_msg, crate::SyncMessage::Slide(_)));
}

#[test]
fn test_game_update_session_player_individual() {
    let fuiz = create_test_fuiz();
    let options = Options::default(); // No teams
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    let player_id = crate::watcher::Id::new();
    let tunnel = MockTunnel::new();
    let tunnel_finder = |id: crate::watcher::Id| {
        if id == player_id { Some(tunnel.clone()) } else { None }
    };

    // Add player
    assert!(
        game.add_unassigned(player_id, TestTick::default(), tunnel_finder)
            .is_ok()
    );
    assert!(
        game.assign_player_name(player_id, "TestPlayer", test_now(), tunnel_finder)
            .is_ok()
    );

    // Update session for individual player (no teams)
    assert_eq!(
        game.update_session(player_id, TestTick::default(), tunnel_finder),
        Reconnect::Reclaimed
    );
}

#[test]
fn test_game_mark_as_done_with_watchers() {
    let fuiz = create_test_fuiz();
    let options = Options::default();
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    let player_id = crate::watcher::Id::new();
    let tunnel = MockTunnel::new();
    let tunnel_finder = |id: crate::watcher::Id| {
        if id == player_id || id == host_id {
            Some(tunnel.clone())
        } else {
            None
        }
    };

    // Add a player
    assert!(
        game.add_unassigned(player_id, TestTick::default(), tunnel_finder)
            .is_ok()
    );
    assert!(
        game.assign_player_name(player_id, "TestPlayer", test_now(), tunnel_finder)
            .is_ok()
    );

    // Mark as done - should remove all watchers
    game.mark_as_done(tunnel_finder);

    assert!(matches!(game.state, State::Done));
}

#[test]
fn test_game_handle_unassigned_manual_names() {
    let fuiz = create_test_fuiz();
    let options = Options {
        random_names: None, // Manual name selection
        ..Default::default()
    };
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    let unassigned_id = crate::watcher::Id::new();
    let tunnel = MockTunnel::new();
    let tunnel_finder = |id: crate::watcher::Id| {
        if id == unassigned_id {
            Some(tunnel.clone())
        } else {
            None
        }
    };

    // Add unassigned - should prompt for name choice
    assert!(
        game.add_unassigned(unassigned_id, TestTick::default(), tunnel_finder)
            .is_ok()
    );

    // Should still be unassigned waiting for name choice
    let watcher_value = game.watchers.get_watcher_value(unassigned_id);
    assert!(matches!(watcher_value, Some(crate::watcher::Value::Unassigned)));
}

#[test]
fn test_game_assign_player_name_invalid() {
    let fuiz = create_test_fuiz();
    let options = Options::default();
    let host_id = crate::watcher::Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());

    let player_id = crate::watcher::Id::new();
    let tunnel = MockTunnel::new();
    let tunnel_finder = |id: crate::watcher::Id| {
        if id == player_id { Some(tunnel.clone()) } else { None }
    };

    // Add unassigned player
    assert!(
        game.add_unassigned(player_id, TestTick::default(), tunnel_finder)
            .is_ok()
    );

    // Try to assign an invalid name (empty string might be invalid depending on validation)
    let result = game.assign_player_name(player_id, "", test_now(), tunnel_finder);
    // The result depends on the names module validation logic
    // This test exercises the error path if empty names are invalid
    if result.is_err() {
        // Should still be unassigned
        let watcher_value = game.watchers.get_watcher_value(player_id);
        assert!(matches!(watcher_value, Some(crate::watcher::Value::Unassigned)));
    }
}

#[test]
fn test_game_alarm_message_variants() {
    // Test that we can construct different alarm message types
    let type_answer_alarm = crate::AlarmMessage::TypeAnswer(crate::slides::type_answer::AlarmMessage {
        index: 0,
        to: crate::slides::type_answer::Phase::Question,
    });
    assert!(matches!(type_answer_alarm, crate::AlarmMessage::TypeAnswer(_)));

    let order_alarm = crate::AlarmMessage::Order(crate::slides::order::AlarmMessage {
        index: 0,
        to: crate::slides::order::Phase::Question,
    });
    assert!(matches!(order_alarm, crate::AlarmMessage::Order(_)));
}

/// Records every alarm a handler schedules, so a test can fire them later.
#[derive(Default)]
struct Scheduled(std::cell::RefCell<Vec<(crate::AlarmMessage, Duration)>>);

impl Scheduled {
    fn sink(&self) -> impl FnOnce(crate::AlarmMessage, Duration) + '_ {
        |alarm, delay| self.0.borrow_mut().push((alarm, delay))
    }

    /// The one alarm scheduled since the last call, if any.
    fn take(&self) -> Option<(crate::AlarmMessage, Duration)> {
        let mut scheduled = self.0.borrow_mut();
        assert!(scheduled.len() <= 1, "a handler scheduled more than one alarm");
        scheduled.pop()
    }

    /// The one alarm scheduled since the last call, which must be an
    /// auto-advance.
    fn take_auto_advance(&self) -> (crate::AlarmMessage, Duration) {
        let scheduled = self.take().expect("nothing was scheduled");
        assert!(matches!(scheduled.0, crate::AlarmMessage::AutoAdvance(_)));
        scheduled
    }
}

fn auto_advance_delays() -> AutoAdvance {
    AutoAdvance {
        enabled: true,
        team_display: Some(Duration::from_secs(2)),
        results: Some(Duration::from_secs(5)),
        leaderboard: Some(Duration::from_secs(3)),
        info_slide: Some(Duration::from_secs(4)),
    }
}

fn two_question_fuiz() -> crate::Fuiz {
    let question = r#"{
        "MultipleChoice": {
            "title": "Question",
            "media": null,
            "introduce_question": 5000000000,
            "time_limit": 30000000000,
            "points_awarded": 1000,
            "answers": [{"correct": true, "content": {"Text": "Answer"}}]
        }
    }"#;
    serde_json::from_str(&format!(r#"{{"title": "Quiz", "slides": [{question}, {question}]}}"#)).unwrap()
}

/// Plays the first slide through to its results, the first screen that
/// waits for the host.
fn game_on_first_results(options: Options, scheduled: &Scheduled) -> (Game, Id) {
    let host_id = Id::new();
    let mut game = Game::new(two_question_fuiz(), options, host_id, &test_settings());
    let tunnel_finder = |_: Id| None::<MockTunnel>;

    game.play(|_, _| {}, TestTick::default(), tunnel_finder);
    while let State::Slide(current_slide) = &game.state
        && !current_slide.state.in_last_phase()
    {
        scheduled.take();
        let next = IncomingMessage::Host(IncomingHostMessage::Next(game.current_host_screen()));
        game.receive_message(host_id, next, scheduled.sink(), TestTick::default(), tunnel_finder);
    }
    (game, host_id)
}

fn fire(game: &mut Game, (alarm, _): &(crate::AlarmMessage, Duration), scheduled: &Scheduled) {
    game.receive_alarm(alarm, scheduled.sink(), TestTick::default(), |_: Id| None::<MockTunnel>);
}

fn send_host(game: &mut Game, host_id: Id, message: IncomingHostMessage, scheduled: &Scheduled) {
    game.receive_message(
        host_id,
        IncomingMessage::Host(message),
        scheduled.sink(),
        TestTick::default(),
        |_: Id| None::<MockTunnel>,
    );
}

fn send_next(game: &mut Game, host_id: Id, scheduled: &Scheduled) {
    let screen = game.current_host_screen();
    send_host(game, host_id, IncomingHostMessage::Next(screen), scheduled);
}

#[test]
fn auto_advance_walks_through_host_paced_screens() {
    let scheduled = Scheduled::default();
    let options = Options::default().with_auto_advance(auto_advance_delays());
    let (mut game, _) = game_on_first_results(options, &scheduled);

    let results_alarm = scheduled.take_auto_advance();
    assert_eq!(results_alarm.1, Duration::from_secs(5));

    fire(&mut game, &results_alarm, &scheduled);
    assert!(matches!(game.state, State::Leaderboard(0)));
    let leaderboard_alarm = scheduled.take_auto_advance();
    assert_eq!(leaderboard_alarm.1, Duration::from_secs(3));

    fire(&mut game, &leaderboard_alarm, &scheduled);
    assert!(matches!(&game.state, State::Slide(current_slide) if current_slide.index == 1));
    // The new slide runs on its own timers, not an auto-advance.
    assert!(!matches!(
        scheduled.take(),
        Some((crate::AlarmMessage::AutoAdvance(_), _))
    ));
}

#[test]
fn auto_advance_is_off_by_default() {
    let scheduled = Scheduled::default();
    let (mut game, host_id) = game_on_first_results(Options::default(), &scheduled);
    assert!(scheduled.take().is_none());

    send_next(&mut game, host_id, &scheduled);
    assert!(matches!(game.state, State::Leaderboard(0)));
    assert!(scheduled.take().is_none());
}

#[test]
fn auto_advance_alarm_is_stale_after_a_manual_next() {
    let scheduled = Scheduled::default();
    let options = Options::default().with_auto_advance(auto_advance_delays());
    let (mut game, host_id) = game_on_first_results(options, &scheduled);
    let results_alarm = scheduled.take_auto_advance();

    send_next(&mut game, host_id, &scheduled);
    assert!(matches!(game.state, State::Leaderboard(0)));
    scheduled.take_auto_advance();

    // The results alarm names a screen the host already left.
    fire(&mut game, &results_alarm, &scheduled);
    assert!(matches!(game.state, State::Leaderboard(0)));
    assert!(scheduled.take().is_none());
}

#[test]
fn paused_auto_advance_holds_until_resumed() {
    let scheduled = Scheduled::default();
    let options = Options::default().with_auto_advance(auto_advance_delays());
    let (mut game, host_id) = game_on_first_results(options, &scheduled);
    let results_alarm = scheduled.take_auto_advance();

    send_host(&mut game, host_id, IncomingHostMessage::AutoAdvance(false), &scheduled);
    assert!(scheduled.take().is_none());
    fire(&mut game, &results_alarm, &scheduled);
    assert!(!matches!(game.state, State::Leaderboard(_)));

    // Resuming schedules afresh; the alarm from before the pause stays dead.
    send_host(&mut game, host_id, IncomingHostMessage::AutoAdvance(true), &scheduled);
    let resumed_alarm = scheduled.take_auto_advance();
    fire(&mut game, &results_alarm, &scheduled);
    assert!(!matches!(game.state, State::Leaderboard(_)));
    fire(&mut game, &resumed_alarm, &scheduled);
    assert!(matches!(game.state, State::Leaderboard(0)));
    scheduled.take_auto_advance();

    // A pause outlasts the screen it was made on.
    send_host(&mut game, host_id, IncomingHostMessage::AutoAdvance(false), &scheduled);
    send_next(&mut game, host_id, &scheduled);
    let State::Slide(current_slide) = &game.state else {
        panic!("expected the second slide");
    };
    assert_eq!(current_slide.index, 1);
    assert!(!matches!(
        scheduled.take(),
        Some((crate::AlarmMessage::AutoAdvance(_), _))
    ));
    assert!(!game.auto_advance_running);
}

#[test]
fn auto_advance_can_be_switched_on_mid_game() {
    let scheduled = Scheduled::default();
    let (mut game, host_id) = game_on_first_results(Options::default(), &scheduled);
    assert!(scheduled.take().is_none());

    send_host(&mut game, host_id, IncomingHostMessage::AutoAdvance(true), &scheduled);
    let (alarm, delay) = scheduled.take_auto_advance();
    assert_eq!(Some(delay), AutoAdvance::default().results);

    fire(&mut game, &(alarm, delay), &scheduled);
    assert!(matches!(game.state, State::Leaderboard(0)));
    assert_eq!(
        Some(scheduled.take_auto_advance().1),
        AutoAdvance::default().leaderboard
    );
}

#[test]
fn host_hears_the_countdown_and_the_switch() {
    let scheduled = Scheduled::default();
    let options = Options::default().with_auto_advance(auto_advance_delays());
    let (mut game, host_id) = game_on_first_results(options, &scheduled);
    scheduled.take_auto_advance();

    let status = game.auto_advance_status(test_now());
    assert!(status.running);
    let next = status.next.expect("the results screen is counting down");
    assert_eq!(next.screen, game.current_host_screen());
    assert_eq!(next.delay, Duration::from_secs(5));
    assert!(next.remaining <= next.delay);

    let tunnel = MockTunnel::new();
    let host_tunnel = |id: Id| (id == host_id).then(|| tunnel.clone());
    game.receive_message(
        host_id,
        IncomingMessage::Host(IncomingHostMessage::AutoAdvance(false)),
        scheduled.sink(),
        TestTick::default(),
        host_tunnel,
    );
    let messages = tunnel.messages.lock().unwrap().clone();
    assert_eq!(messages, [r#"{"Game":{"AutoAdvance":{"running":false,"next":null}}}"#]);
    assert!(game.auto_advance_status(test_now()).next.is_none());

    // Back on, the countdown starts over and the host is told.
    game.receive_message(
        host_id,
        IncomingMessage::Host(IncomingHostMessage::AutoAdvance(true)),
        scheduled.sink(),
        TestTick::default(),
        host_tunnel,
    );
    scheduled.take_auto_advance();
    let messages = tunnel.messages.lock().unwrap().clone();
    assert_eq!(messages.len(), 2);
    assert!(messages[1].contains(r#""running":true"#) && messages[1].contains(r#""delay":5000"#));
}

#[test]
fn repeated_resume_keeps_the_pending_alarm() {
    let scheduled = Scheduled::default();
    let options = Options::default().with_auto_advance(auto_advance_delays());
    let (mut game, host_id) = game_on_first_results(options, &scheduled);
    let results_alarm = scheduled.take_auto_advance();

    send_host(&mut game, host_id, IncomingHostMessage::AutoAdvance(true), &scheduled);
    assert!(scheduled.take().is_none());
    fire(&mut game, &results_alarm, &scheduled);
    assert!(matches!(game.state, State::Leaderboard(0)));
}

#[test]
fn info_slide_auto_advances_only_without_a_duration_of_its_own() {
    let fuiz: crate::Fuiz = serde_json::from_str(
        r#"{"title": "Info", "slides": [
            {"InfoSlide": {"title": "Host-paced", "media": null}},
            {"InfoSlide": {"title": "Timed", "media": null, "duration": 10000}}
        ]}"#,
    )
    .unwrap();
    let options = Options::default().with_auto_advance(auto_advance_delays());
    let host_id = Id::new();
    let mut game = Game::new(fuiz, options, host_id, &test_settings());
    let scheduled = Scheduled::default();
    send_next(&mut game, host_id, &scheduled);

    let info_alarm = scheduled.take_auto_advance();
    assert_eq!(info_alarm.1, Duration::from_secs(4));

    fire(&mut game, &info_alarm, &scheduled);
    assert!(matches!(&game.state, State::Slide(current_slide) if current_slide.index == 1));
    let (own_alarm, delay) = scheduled.take().expect("the timed slide schedules its own alarm");
    assert!(matches!(own_alarm, crate::AlarmMessage::InfoSlide(_)));
    assert_eq!(delay, Duration::from_secs(10));
}

#[test]
fn auto_advance_options_parse_and_validate() {
    let options: Options = serde_json::from_str(
        r#"{"random_names": null, "show_answers": false, "no_leaderboard": false, "teams": null,
            "auto_advance": {"results": 5000, "leaderboard": null}}"#,
    )
    .unwrap();
    assert_eq!(options.auto_advance.results, Some(Duration::from_secs(5)));
    assert_eq!(options.auto_advance.leaderboard, None);
    // Missing fields fall back to the defaults, not to `None`.
    assert_eq!(options.auto_advance.info_slide, AutoAdvance::default().info_slide);
    assert!(!options.auto_advance.enabled);

    let switched_on: Options = serde_json::from_str(
        r#"{"random_names": null, "show_answers": false, "no_leaderboard": false, "teams": null,
            "auto_advance": {"enabled": true}}"#,
    )
    .unwrap();
    assert_eq!(
        switched_on.auto_advance,
        AutoAdvance {
            enabled: true,
            ..AutoAdvance::default()
        }
    );
    assert!(options.validate_with(&test_settings()).is_ok());

    let legacy: Options = serde_json::from_str(
        r#"{"random_names": null, "show_answers": false, "no_leaderboard": false, "teams": null}"#,
    )
    .unwrap();
    assert_eq!(legacy.auto_advance, AutoAdvance::default());

    for out_of_bounds in [Duration::ZERO, Duration::from_secs(241)] {
        let options = Options::default().with_auto_advance(AutoAdvance {
            leaderboard: Some(out_of_bounds),
            ..auto_advance_delays()
        });
        assert!(options.validate_with(&test_settings()).is_err());
    }
}
