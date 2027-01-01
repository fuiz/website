//! A connection that goes wrong in every way it can, with a server and a clock made up here.

use fuiz_client::{
    Condition::{self, *},
    Connection, GameStatus,
    Happened::{self, *},
    Past, Role, Side, Step,
};

const BOTH: [Role; 2] = [Role::Player, Role::Host];

/// What becomes of every attempt to reach the server.
#[derive(Debug, Clone, Copy, PartialEq)]
enum Server {
    /// It is there, and says what to show at once.
    Fine,
    /// It is there, but hangs up after that.
    HangsUp,
    /// It is there, and lets go of every connection before a word.
    Refuses,
    /// It is there, but connections never open.
    Hangs,
    /// It says something, but not what to show.
    Speechless,
    /// Nothing gets there.
    Unreachable,
    /// It is there, and the game is over. It still has the results.
    Over,
    /// It no longer has those either.
    Forgot,
}

/// Someone in a game, and everything around them.
struct Device {
    connection: Connection,
    now: f64,
    wake_at: Option<f64>,
    server: Server,
    /// Whether this is the host, who can ask for a reply, and the connection passes that on.
    replies: bool,
    /// What was done, and when.
    log: Vec<(f64, Step)>,
}

impl Device {
    /// Opens a page.
    fn new(role: Role, past: Past, server: Server) -> Self {
        let mut device = Self {
            connection: Connection::new(role, past, 0.5, 0.0),
            now: 0.0,
            wake_at: None,
            server,
            replies: true,
            log: Vec::new(),
        };
        device.tell(Wake);
        device.connect();
        device
    }

    /// Someone in the middle of a game that went fine for a minute, without a question that is
    /// about to end.
    fn playing(role: Role) -> Self {
        let mut device = Self::new(role, Past::New, Server::Fine);
        device.pass(60_000.0);
        device.log.clear();
        device
    }

    fn tell(&mut self, what: Happened) {
        let todo = self.connection.tell(what, self.now);
        self.wake_at = todo.wake_in.map(|wait| self.now + wait);
        for step in todo.steps {
            self.log.push((self.now, step));
            match step {
                Step::Open => self.connect(),
                Step::AskStatus => match self.server {
                    Server::Unreachable => self.answer(GameStatus::Unreachable),
                    Server::Over | Server::Forgot => self.answer(GameStatus::Over),
                    _ => self.answer(GameStatus::On),
                },
                Step::CheckIn if self.replies => self.settle(None),
                _ => {}
            }
        }
    }

    fn connect(&mut self) {
        match self.server {
            Server::Fine => self.settle(None),
            Server::HangsUp => {
                self.settle(None);
                self.cut();
            }
            Server::Refuses | Server::Unreachable | Server::Forgot => self.cut(),
            Server::Hangs => {}
            Server::Speechless => self.tell(Heard {
                settled: false,
                due: None,
                over: false,
            }),
            Server::Over => self.tell(Heard {
                settled: true,
                due: None,
                over: true,
            }),
        }
    }

    fn answer(&mut self, status: GameStatus) {
        self.tell(Answered { status });
    }

    /// The server says what to show, and when there is more.
    fn settle(&mut self, due: Option<u64>) {
        self.tell(Heard {
            settled: true,
            due,
            over: false,
        });
    }

    fn cut(&mut self) {
        self.tell(Closed { code: 1006 });
    }

    /// Cuts the line, with the server doing this from then on.
    fn cut_with(&mut self, server: Server) {
        self.server = server;
        self.cut();
    }

    /// The line goes dead without a word.
    fn freeze(&mut self) {
        self.replies = false;
    }

    /// Lets time go by.
    fn pass(&mut self, time: f64) {
        let end = self.now + time;
        while let Some(at) = self.wake_at.filter(|at| *at <= end) {
            self.now = at;
            self.tell(Wake);
        }
        self.now = end;
    }

    /// When a step was taken, since the log was cleared.
    fn times(&self, step: Step) -> Vec<f64> {
        let matching = self.log.iter().filter(|(_, other)| *other == step);
        matching.map(|(at, _)| *at).collect()
    }

    fn opened(&self) -> usize {
        self.times(Step::Open).len()
    }

    fn asked(&self) -> usize {
        self.times(Step::AskStatus).len()
    }

    /// Everything that was shown.
    fn shown(&self) -> Vec<Condition> {
        let shown = self.log.iter().filter_map(|(_, step)| match step {
            Step::Show { condition } => Some(*condition),
            _ => None,
        });
        shown.collect()
    }

    /// Nothing may bring this connection back.
    #[track_caller]
    fn is_done(&mut self) {
        self.log.clear();
        self.server = Server::Fine;
        for what in [Online, Offline, Hidden, Closed { code: 1006 }, TakenOver, Asked] {
            self.tell(what);
        }
        self.pass(60_000.0);
        self.tell(Shown);
        self.pass(60_000.0);
        assert_eq!(self.log, [], "it was over");
    }
}

#[test]
fn a_server_that_this_app_cannot_follow_is_left_alone() {
    for side in [Side::App, Side::Server] {
        for role in [Role::Host, Role::Player] {
            let mut device = Device::playing(role);
            device.tell(Happened::Outdated { side });
            assert_eq!(device.shown(), [Condition::Outdated { side }]);
            device.is_done();
        }
    }
}

mod a_dropped_connection {
    use super::*;

    #[test]
    fn is_back_at_once() {
        for role in BOTH {
            let mut device = Device::playing(role);
            device.cut();
            device.pass(1000.0);
            assert_eq!(device.shown(), [Reconnecting, Fine]);
            assert_eq!((device.asked(), device.opened()), (1, 1));
            assert_eq!(device.times(Step::Open), [60_300.0]);
        }
    }

    #[test]
    fn is_tried_again_less_and_less_often() {
        for role in BOTH {
            let mut device = Device::playing(role);
            device.cut_with(Server::Unreachable);
            device.pass(13_000.0);
            let asked: Vec<_> = device.times(Step::AskStatus).iter().map(|at| at - 60_000.0).collect();
            assert_eq!(asked, [300.0, 900.0, 2100.0, 4500.0, 8500.0, 12_500.0]);

            // No connection is opened before the server is there.
            assert_eq!(device.opened(), 0);
            device.server = Server::Fine;
            device.pass(4000.0);
            assert_eq!(device.shown(), [Reconnecting, Fine]);
            assert_eq!(device.opened(), 1);
        }
    }

    #[test]
    fn is_given_up_until_the_device_is_back() {
        for role in BOTH {
            let mut device = Device::playing(role);
            device.cut_with(Server::Unreachable);
            device.pass(200_000.0);
            assert_eq!(device.asked(), 30);
            assert_eq!(device.shown(), [Reconnecting, Unreachable { joined: true }]);

            // Behind that notice, trying again is quiet and short.
            device.log.clear();
            device.tell(Online);
            device.pass(200_000.0);
            assert_eq!((device.opened(), device.asked()), (1, 2));
            assert_eq!(device.shown(), []);

            device.server = Server::Fine;
            device.tell(Online);
            assert_eq!(device.shown(), [Fine]);
        }
    }

    #[test]
    fn is_not_tried_from_the_background_once_given_up() {
        for role in BOTH {
            let mut device = Device::playing(role);
            device.cut_with(Server::Unreachable);
            device.tell(Hidden);
            device.pass(200_000.0);
            device.server = Server::Fine;
            device.tell(Online);
            assert_eq!(device.opened(), 0);
            device.tell(Shown);
            assert_eq!(device.opened(), 1);
        }
    }

    #[test]
    fn is_tried_at_once_when_the_device_is_back() {
        for (role, event) in BOTH.into_iter().flat_map(|role| [(role, Online), (role, Shown)]) {
            let mut device = Device::playing(role);
            device.tell(Hidden);
            device.cut_with(Server::Unreachable);
            device.pass(9000.0);
            device.server = Server::Fine;
            device.tell(event);
            assert_eq!(device.times(Step::Open), [device.now]);
        }
    }

    #[test]
    fn of_a_server_that_hangs_up_on_everyone_is_given_up_too() {
        for (role, server) in BOTH
            .into_iter()
            .flat_map(|role| [(role, Server::HangsUp), (role, Server::Refuses)])
        {
            let mut device = Device::playing(role);
            device.cut_with(server);
            device.pass(20_000.0);
            assert!(device.opened() <= 8, "{} in 20 seconds", device.opened());
            device.pass(200_000.0);
            assert_eq!(device.asked(), 30);
            assert_eq!(device.shown().last(), Some(&Unreachable { joined: true }));
        }
    }

    #[test]
    fn that_hangs_when_opened_again_is_closed() {
        for role in BOTH {
            let mut device = Device::playing(role);
            device.cut_with(Server::Hangs);
            device.pass(10_299.0);
            assert_eq!(device.opened(), 1);
            device.server = Server::Fine;
            device.pass(1000.0);
            assert_eq!(device.opened(), 2);
            assert_eq!(device.shown(), [Reconnecting, Fine]);
        }
    }

    #[test]
    fn may_have_lost_the_last_answer() {
        let mut device = Device::playing(Role::Player);
        device.cut_with(Server::Refuses);
        device.pass(5000.0);
        // Not with each attempt: only the first had carried any.
        assert_eq!(device.times(Step::DoubtAnswer), [60_000.0]);
    }
}

mod a_game_that_is_over {
    use super::*;

    #[test]
    fn shows_its_results() {
        for role in BOTH {
            let mut device = Device::playing(role);
            device.cut_with(Server::Over);
            device.pass(1000.0);
            assert_eq!(device.shown(), [Reconnecting, Fine]);
            assert_eq!(device.opened(), 1);
            device.is_done();
        }
    }

    #[test]
    fn has_none_once_the_server_forgot() {
        for role in BOTH {
            let mut device = Device::playing(role);
            device.cut_with(Server::Forgot);
            device.pass(1000.0);
            assert_eq!(device.shown(), [Reconnecting, Over { known: true }]);
            assert_eq!(device.opened(), 1);
            device.is_done();
        }
    }

    #[test]
    fn may_never_have_been_one() {
        for role in BOTH {
            for (past, known) in [(Past::New, false), (Past::Returning, true), (Past::Finished, true)] {
                let mut device = Device::new(role, past, Server::Forgot);
                device.pass(1000.0);
                assert_eq!(device.shown(), [Over { known }]);
                assert_eq!(device.opened(), 0, "asking was enough");
                device.is_done();
            }
        }
    }

    #[test]
    fn has_its_results_here_even_if_the_server_is_gone() {
        for role in BOTH {
            let mut device = Device::new(role, Past::Finished, Server::Unreachable);
            device.pass(10_000.0);
            assert_eq!(device.shown(), [Over { known: true }]);

            // Unless the code has since gone to another game.
            let mut device = Device::new(role, Past::Finished, Server::Fine);
            device.cut_with(Server::Unreachable);
            device.pass(200_000.0);
            assert_eq!(device.shown().last(), Some(&Unreachable { joined: true }));
        }
    }

    #[test]
    fn is_left_alone() {
        for role in BOTH {
            Device::new(role, Past::New, Server::Over).is_done();
        }
    }
}

mod the_first_connection {
    use super::*;

    #[test]
    fn is_given_up_sooner() {
        for role in BOTH {
            let mut device = Device::new(role, Past::New, Server::Unreachable);
            device.pass(200_000.0);
            assert_eq!(device.asked(), 3);
            assert_eq!(device.shown(), [Unreachable { joined: false }]);
            device.server = Server::Fine;
            device.tell(Online);
            assert_eq!(device.shown(), [Unreachable { joined: false }, Fine]);
        }
    }

    #[test]
    fn has_nothing_to_come_back_to_while_it_hangs() {
        for role in BOTH {
            let mut device = Device::new(role, Past::New, Server::Hangs);
            device.pass(200_000.0);
            assert_eq!(device.opened(), 2);
            assert_eq!(device.shown(), [Unreachable { joined: false }]);
        }
    }

    #[test]
    fn may_be_slow() {
        for role in BOTH {
            let mut device = Device::new(role, Past::New, Server::Hangs);
            device.pass(9000.0);
            device.settle(None);
            assert_eq!(device.log, []);
        }
    }

    #[test]
    fn may_lead_to_a_locked_game() {
        let mut device = Device::new(Role::Player, Past::New, Server::Speechless);
        device.pass(3999.0);
        assert_eq!(device.asked(), 0);
        device.pass(1.0);
        assert_eq!(device.shown(), [Locked]);
        device.is_done();
    }

    #[test]
    fn may_lead_to_a_game_that_was_forgotten() {
        let mut device = Device::new(Role::Player, Past::New, Server::Speechless);
        device.server = Server::Forgot;
        device.pass(5000.0);
        assert_eq!(device.shown(), [Over { known: false }]);
    }

    #[test]
    fn may_die_after_a_word() {
        let mut device = Device::new(Role::Player, Past::New, Server::Speechless);
        device.server = Server::Unreachable;
        device.pass(200_000.0);
        assert_eq!(device.shown(), [Unreachable { joined: false }]);
    }

    #[test]
    fn is_not_locked_if_the_server_goes_on_to_say_what_to_show() {
        let mut connection = Connection::new(Role::Player, Past::New, 0.5, 0.0);
        let heard = |settled| Heard {
            settled,
            due: None,
            over: false,
        };
        connection.tell(heard(false), 100.0);
        assert_eq!(connection.tell(Wake, 4100.0).steps, [Step::AskStatus]);
        connection.tell(heard(true), 4200.0);
        let status = GameStatus::On;
        assert_eq!(connection.tell(Answered { status }, 4300.0).steps, []);
    }
}

mod a_line_that_died_without_a_word {
    use super::*;

    #[test]
    fn is_noticed_by_the_host() {
        let mut device = Device::playing(Role::Host);
        device.freeze();
        device.pass(60_000.0);
        // Everything was still fine at one minute, when it was last asked.
        assert_eq!(device.times(Step::CheckIn)[0], 80_000.0);
        let shown: Vec<_> = device
            .log
            .iter()
            .filter(|(_, step)| matches!(step, Step::Show { .. }))
            .collect();
        let (slow, back) = (shown[0], shown[1]);
        assert_eq!(
            *slow,
            (
                84_000.0,
                Step::Show {
                    condition: Reconnecting
                }
            )
        );
        assert_eq!(*back, (90_300.0, Step::Show { condition: Fine }));
    }

    #[test]
    fn is_noticed_by_a_player_once_time_is_up() {
        let mut device = Device::playing(Role::Player);
        device.settle(Some(5000));
        device.pass(8999.0);
        assert_eq!(device.log, []);
        device.pass(1000.0);
        assert_eq!(device.opened(), 1);
        assert_eq!(device.shown(), [Reconnecting, Fine]);
    }

    #[test]
    fn is_not_if_a_question_has_no_end() {
        let mut device = Device::playing(Role::Player);
        device.pass(600_000.0);
        assert_eq!(device.log, []);
    }

    #[test]
    fn is_noticed_when_something_gets_no_reply() {
        let mut device = Device::playing(Role::Host);
        device.tell(Asked);
        device.pass(9000.0);
        device.tell(Asked);
        assert_eq!(device.shown(), [Reconnecting]);
        device.pass(1000.0);
        // Counted from the first time.
        assert_eq!(device.times(Step::Close), [70_000.0]);

        // A player may have asked for a name in a game that was locked meanwhile.
        let mut device = Device::playing(Role::Player);
        device.tell(Asked);
        device.pass(4000.0);
        assert_eq!(device.times(Step::Close), [64_000.0]);
    }

    #[test]
    fn is_not_suspected_after_a_reply() {
        for role in BOTH {
            let mut device = Device::playing(role);
            device.tell(Asked);
            device.pass(3000.0);
            device.settle(None);
            device.pass(15_000.0);
            assert_eq!(device.log, []);
        }
    }
}

mod a_screen_that_was_dark {
    use super::*;

    #[test]
    fn gets_a_player_a_new_connection_if_it_was_for_long() {
        let mut device = Device::playing(Role::Player);
        device.tell(Hidden);
        device.pass(4000.0);
        device.tell(Shown);
        assert_eq!(device.log, []);

        // Not when it wasn't dark at all
        device.tell(Shown);
        assert_eq!(device.log, []);

        device.tell(Hidden);
        device.pass(7000.0);
        device.tell(Shown);
        // What was answered before went out over a good connection, so that isn't doubted.
        assert_eq!(device.log, [(71_000.0, Step::Open)]);
    }

    #[test]
    fn mentions_it_if_that_takes_long() {
        let mut device = Device::playing(Role::Player);
        device.server = Server::Hangs;
        device.tell(Hidden);
        device.pass(7000.0);
        device.tell(Shown);
        device.pass(1499.0);
        assert_eq!(device.shown(), []);
        device.pass(1.0);
        assert_eq!(device.shown(), [Reconnecting]);
        device.settle(None);
        assert_eq!(device.shown(), [Reconnecting, Fine]);
    }

    #[test]
    fn opens_one_connection_even_if_the_network_is_back_as_well() {
        let mut device = Device::playing(Role::Player);
        device.server = Server::Hangs;
        device.tell(Hidden);
        device.pass(7000.0);
        device.tell(Shown);
        device.tell(Online);
        assert_eq!(device.opened(), 1);
    }

    #[test]
    fn has_the_host_ask() {
        let mut device = Device::playing(Role::Host);
        device.tell(Hidden);
        device.pass(600_000.0);
        assert_eq!(device.log, [], "nobody is looking");
        device.tell(Shown);
        device.pass(10_000.0);
        assert_eq!(device.log, [(660_000.0, Step::CheckIn)]);

        device.freeze();
        device.tell(Hidden);
        device.tell(Shown);
        device.pass(11_000.0);
        assert_eq!(device.shown(), [Reconnecting, Fine]);
        assert_eq!(device.opened(), 1);
    }
}

mod a_device_without_a_network {
    use super::*;

    #[test]
    fn has_the_host_make_sure() {
        let mut device = Device::playing(Role::Host);
        device.tell(Offline);
        device.pass(5000.0);
        assert_eq!(device.log, [(60_000.0, Step::CheckIn)], "it was mistaken");

        // Nor is a good connection cut behind another tab.
        device.log.clear();
        device.tell(Hidden);
        device.tell(Offline);
        device.pass(5000.0);
        assert_eq!(device.log, [(65_000.0, Step::CheckIn)]);

        device.freeze();
        device.server = Server::Unreachable;
        device.tell(Offline);
        device.pass(999.0);
        assert_eq!(device.shown(), []);
        device.pass(1.0);
        assert_eq!(device.shown(), [Reconnecting]);
    }

    #[test]
    fn leaves_a_player_alone_until_it_is_back() {
        let mut device = Device::playing(Role::Player);
        device.tell(Offline);
        device.pass(5000.0);
        assert_eq!(device.log, []);
        device.tell(Online);
        assert_eq!(device.log, [(65_000.0, Step::DoubtAnswer), (65_000.0, Step::Open)]);
    }

    #[test]
    fn has_the_host_ask_once_it_is_back() {
        let mut device = Device::playing(Role::Host);
        device.tell(Online);
        device.pass(5000.0);
        assert_eq!(device.log, [(60_000.0, Step::CheckIn)]);
    }
}

#[test]
fn a_game_opened_elsewhere_is_left_to_it() {
    for (role, event) in BOTH
        .into_iter()
        .flat_map(|role| [(role, Closed { code: 4141 }), (role, TakenOver)])
    {
        let mut device = Device::playing(role);
        device.tell(event);
        assert_eq!(device.shown(), [Elsewhere]);
        device.is_done();
    }
}

#[test]
fn a_class_does_not_come_back_in_the_same_instant() {
    let pause = |luck| {
        let mut connection = Connection::new(Role::Player, Past::New, luck, 0.0);
        connection.tell(Closed { code: 1006 }, 0.0).wake_in
    };
    assert_eq!((pause(0.0), pause(1.0)), (Some(150.0), Some(450.0)));
}
