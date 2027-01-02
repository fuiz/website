//! Follows one game: holds the connection, and does what `fuiz-client` says came of each message.

use std::{
    cell::{Cell, RefCell},
    rc::Rc,
    time::{Duration, SystemTime, UNIX_EPOCH},
};

use fuiz_client::{
    Condition, Connection, Happened, Past, Player, PlayerUpdate, Role, Step, introduction,
    view::{Answer, PlayerView},
};
use gtk::glib::{self, clone};

use crate::server::{NetworkWatch, Server, on_network_change};

/// What a connection that broke off is closed with.
const BROKEN: u16 = 1006;

/// All there is to draw.
#[derive(Debug, Clone, Default)]
pub struct Shown {
    /// What the game is at, once the server has said so.
    pub view: Option<PlayerView>,
    /// Names the screen, so a new one can be told from something new on this one.
    pub screen: String,
    /// Whether the question on it has this player's answer.
    pub answered: bool,
    /// The player's name.
    pub name: Option<String>,
    /// Everyone else on their team.
    pub teammates: Vec<String>,
    /// Whether the answers may be read here before the results.
    pub show_answers: bool,
    /// The set of symbols the host chose.
    pub symbols: Option<String>,
    /// How things are with the connection.
    pub condition: Option<Condition>,
}

type Draw = dyn Fn(&Rc<Game>, &Shown);

/// A game someone plays along in. It is left when this is dropped.
pub struct Game {
    code: String,
    /// Where it is played.
    pub server: Server,
    player: RefCell<Player>,
    connection: RefCell<Connection>,
    shown: RefCell<Shown>,
    draw: Box<Draw>,

    /// What the server knows this player by.
    id: RefCell<Option<String>>,
    socket: RefCell<Option<soup::WebsocketConnection>>,
    /// Counts the connections, so that nothing is heard of one that was given up.
    line: Cell<u32>,
    timer: RefCell<Option<glib::SourceId>>,
    network: RefCell<Option<NetworkWatch>>,
}

impl Game {
    /// Goes into the game with this code, and calls `draw` whenever there is something new to see.
    pub fn join(server: Server, code: &str, draw: impl Fn(&Rc<Self>, &Shown) + 'static) -> Rc<Self> {
        let game = Rc::new(Self {
            code: code.into(),
            server,
            player: RefCell::new(Player::new(code, None)),
            connection: RefCell::new(Connection::new(Role::Player, Past::New, fastrand::f64(), now())),
            shown: RefCell::default(),
            draw: Box::new(draw),
            id: RefCell::default(),
            socket: RefCell::default(),
            line: Cell::default(),
            timer: RefCell::default(),
            network: RefCell::default(),
        });
        let watch = on_network_change(clone!(
            #[weak]
            game,
            move |available| game.tell(if available { Happened::Online } else { Happened::Offline })
        ));
        game.network.replace(Some(watch));
        game.open();
        game.tell(Happened::Wake);
        game
    }

    /// Asks for a name.
    pub fn choose_name(self: &Rc<Self>, name: &str) {
        let update = self.player.borrow_mut().choose_name(name);
        self.apply(update);
    }

    /// Answers the question on screen.
    pub fn answer(self: &Rc<Self>, answer: Answer) {
        let update = self.player.borrow_mut().answer(answer, now());
        self.apply(update);
    }

    /// Asks for someone on the same team, by their name or the start of it.
    pub fn search_teammate(self: &Rc<Self>, name: &str) {
        let update = self.player.borrow().search_teammate(name);
        self.apply(update);
    }

    /// Takes that back.
    pub fn deselect_teammate(self: &Rc<Self>, name: &str) {
        let update = self.player.borrow().deselect_teammate(name);
        self.apply(update);
    }

    /// Does what came of a message, a name or an answer. What is `None` has not changed.
    fn apply(self: &Rc<Self>, update: PlayerUpdate) {
        if let Some(id) = update.remember {
            self.id.replace(Some(id));
        }
        {
            let mut shown = self.shown.borrow_mut();
            if let Some(name) = update.name {
                shown.name = Some(name);
            }
            if let Some(teammates) = update.teammates {
                shown.teammates = teammates;
            }
            if let Some(presentation) = update.presentation {
                shown.symbols = presentation.symbols;
            }
            if let Some(show_answers) = update.show_answers {
                shown.show_answers = show_answers;
            }
            if let Some(view) = update.view {
                shown.view = Some(view);
            }
            if let Some(answered) = update.has_answered {
                shown.answered = answered;
            }
            if let Some(screen) = update.screen {
                shown.screen = screen;
            }
        }
        self.redraw();
        if let Some(message) = update.send
            && let Some(socket) = &*self.socket.borrow()
            && socket.state() == soup::WebsocketState::Open
        {
            socket.send_text(&message);
        }
        for what in update.tell {
            self.tell(what);
        }
    }

    /// Draws a copy, as drawing can lead to something new.
    fn redraw(self: &Rc<Self>) {
        let shown = self.shown.borrow().clone();
        (self.draw)(self, &shown);
    }

    /// Tells the connection what happened, and does what it says.
    fn tell(self: &Rc<Self>, what: Happened) {
        let todo = self.connection.borrow_mut().tell(what, now());
        if let Some(timer) = self.timer.take() {
            timer.remove();
        }
        if let Some(wait) = todo.wake_in {
            let wake = clone!(
                #[weak(rename_to = game)]
                self,
                move || {
                    // It has gone off, so there is nothing left to stop
                    game.timer.take();
                    game.tell(Happened::Wake);
                }
            );
            let wait = Duration::from_secs_f64(wait.max(0.0) / 1000.0);
            self.timer.replace(Some(glib::timeout_add_local_once(wait, wake)));
        }
        for step in todo.steps {
            match step {
                Step::Open => self.open(),
                Step::Close => self.close(),
                Step::AskStatus => self.ask_status(),
                Step::CheckIn => {} // Only for hosts
                Step::DoubtAnswer => self.player.borrow_mut().doubt_answer(now()),
                Step::Show { condition } => {
                    self.shown.borrow_mut().condition = Some(condition);
                    self.redraw();
                }
            }
        }
    }

    fn open(self: &Rc<Self>) {
        self.close();
        self.player.borrow_mut().reconnect();
        let line = self.line.get();
        let (server, code, id) = (self.server.clone(), self.code.clone(), self.id.borrow().clone());
        let game = Rc::downgrade(self);
        glib::spawn_future_local(async move {
            let socket = server.watch(&code, id.as_deref()).await;
            // It may have been left or given up meanwhile
            let Some(game) = game.upgrade().filter(|game| game.line.get() == line) else {
                return;
            };
            let Some(socket) = socket else {
                game.tell(Happened::Closed { code: BROKEN });
                return;
            };
            socket.connect_message(clone!(
                #[weak]
                game,
                move |_, _, message| {
                    if game.line.get() == line {
                        game.receive(&String::from_utf8_lossy(message));
                    }
                }
            ));
            socket.connect_closed(clone!(
                #[weak]
                game,
                move |socket| {
                    if game.line.get() == line {
                        let code = socket.close_code();
                        game.tell(Happened::Closed {
                            code: if code == 0 { BROKEN } else { code },
                        });
                    }
                }
            ));
            socket.send_text(&introduction(id.as_deref()));
            game.socket.replace(Some(socket));
        });
    }

    fn receive(self: &Rc<Self>, message: &str) {
        let update = self.player.borrow_mut().receive(message, now());
        self.apply(update);
    }

    fn close(&self) {
        self.line.set(self.line.get() + 1);
        if let Some(socket) = self.socket.take()
            && socket.state() == soup::WebsocketState::Open
        {
            socket.close(1000, None);
        }
    }

    fn ask_status(self: &Rc<Self>) {
        let (server, code, line) = (self.server.clone(), self.code.clone(), self.line.get());
        let game = Rc::downgrade(self);
        glib::spawn_future_local(async move {
            let status = server.status(&code).await;
            if let Some(game) = game.upgrade().filter(|game| game.line.get() == line) {
                game.tell(Happened::Answered { status });
            }
        });
    }
}

impl Drop for Game {
    fn drop(&mut self) {
        self.close();
        if let Some(timer) = self.timer.take() {
            timer.remove();
        }
    }
}

/// The time in milliseconds.
fn now() -> f64 {
    let since = SystemTime::now().duration_since(UNIX_EPOCH);
    since.map_or(0.0, |since| since.as_secs_f64() * 1000.0)
}
