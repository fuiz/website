//! What the website loads. Updates come out, and answers go in, as plain JavaScript objects of the
//! types that `build.sh` writes down.

use serde::{Serialize, de::DeserializeOwned};
use wasm_bindgen::prelude::*;

use crate::{Connection, Happened, Host, Past, Player, Practice, Role, view::Answer};

#[wasm_bindgen(typescript_custom_section)]
const TYPES: &str =
    "import type { Answer, Fuiz, Happened, HostUpdate, PlayerUpdate, PracticeView, Todo } from './types';";

#[wasm_bindgen]
extern "C" {
    #[wasm_bindgen(js_namespace = JSON, js_name = parse)]
    fn from_json(text: &str) -> JsValue;
    #[wasm_bindgen(js_namespace = JSON, js_name = stringify)]
    fn to_json(value: &JsValue) -> String;
    #[wasm_bindgen(js_namespace = Math)]
    fn random() -> f64;
}

fn object(value: &impl Serialize) -> JsValue {
    from_json(&serde_json::to_string(value).unwrap_or_default())
}

/// What an object stands for, if it is of that type.
fn read<T: DeserializeOwned>(value: &JsValue) -> Option<T> {
    let value = serde_json::from_str::<serde_json::Value>(&to_json(value)).ok()?;
    T::deserialize(value).ok()
}

/// Looks after the connection to one game.
#[wasm_bindgen]
pub struct ConnectionSession(Connection);

#[wasm_bindgen]
#[allow(missing_docs)]
impl ConnectionSession {
    /// For a connection that was opened at `now`.
    #[wasm_bindgen(constructor)]
    pub fn new(role: Role, past: Past, now: f64) -> Self {
        Self(Connection::new(role, past, random(), now))
    }

    #[wasm_bindgen(unchecked_return_type = "Todo")]
    pub fn tell(&mut self, #[wasm_bindgen(unchecked_param_type = "Happened")] what: &JsValue, now: f64) -> JsValue {
        object(&self.0.tell(read(what).unwrap_or(Happened::Wake), now))
    }
}

/// One player's side of a game.
#[wasm_bindgen]
pub struct PlayerSession(Player);

#[wasm_bindgen]
#[allow(missing_docs)]
impl PlayerSession {
    /// `kept` is the answer that was kept last, if any.
    #[wasm_bindgen(constructor)]
    #[allow(clippy::needless_pass_by_value)] // wasm-bindgen has no other way.
    pub fn new(code: &str, kept: Option<String>) -> Self {
        Self(Player::new(code, kept.as_deref()))
    }

    #[wasm_bindgen(unchecked_return_type = "PlayerUpdate")]
    pub fn receive(&mut self, text: &str, now: f64) -> JsValue {
        object(&self.0.receive(text, now))
    }

    #[wasm_bindgen(unchecked_return_type = "PlayerUpdate")]
    pub fn answer(&mut self, #[wasm_bindgen(unchecked_param_type = "Answer")] answer: &JsValue, now: f64) -> JsValue {
        object(&read::<Answer>(answer).map_or_default(|answer| self.0.answer(answer, now)))
    }

    #[wasm_bindgen(unchecked_return_type = "PlayerUpdate")]
    pub fn choose_name(&mut self, name: &str) -> JsValue {
        object(&self.0.choose_name(name))
    }

    pub fn reconnect(&mut self) {
        self.0.reconnect();
    }

    pub fn doubt_answer(&mut self, now: f64) {
        self.0.doubt_answer(now);
    }

    pub fn give_up(&mut self) {
        self.0.give_up();
    }

    #[wasm_bindgen(getter)]
    pub fn settled(&self) -> bool {
        self.0.is_settled()
    }

    #[wasm_bindgen(getter)]
    pub fn owes_answer(&self) -> bool {
        self.0.owes_answer()
    }

    #[wasm_bindgen(getter)]
    pub fn has_answered(&self) -> bool {
        self.0.has_answered()
    }

    #[wasm_bindgen(getter)]
    pub fn screen(&self) -> String {
        self.0.screen()
    }
}

/// Asks the server who is called something like this.
#[wasm_bindgen]
pub fn search_teammate(query: &str) -> String {
    crate::search_teammate(query)
}

/// Takes someone off the list of wanted teammates.
#[wasm_bindgen]
pub fn deselect_teammate(name: &str) -> String {
    crate::deselect_teammate(name)
}

/// The host's side of a game.
#[wasm_bindgen]
#[derive(Default)]
pub struct HostSession(Host);

#[wasm_bindgen]
#[allow(missing_docs)]
impl HostSession {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Self {
        Self::default()
    }

    #[wasm_bindgen(unchecked_return_type = "HostUpdate")]
    pub fn receive(&mut self, text: &str) -> JsValue {
        object(&self.0.receive(text))
    }

    pub fn reconnect(&mut self) {
        self.0.reconnect();
    }

    pub fn next(&self) -> Option<String> {
        self.0.next()
    }

    pub fn advanced(&mut self) {
        self.0.advanced();
    }

    pub fn request_responses(&mut self) -> String {
        self.0.request_responses()
    }

    pub fn request_team_rosters(&self) -> String {
        self.0.request_team_rosters()
    }

    pub fn end(&self) -> String {
        self.0.end()
    }

    pub fn lock(&self, locked: bool) -> String {
        self.0.lock(locked)
    }

    pub fn kick(&self, name: &str) -> String {
        self.0.kick(name)
    }

    pub fn auto_advance(&self, running: bool) -> String {
        self.0.auto_advance(running)
    }

    #[wasm_bindgen(getter)]
    pub fn can_advance(&self) -> bool {
        self.0.can_advance()
    }

    #[wasm_bindgen(getter)]
    pub fn has_results(&self) -> bool {
        self.0.has_results()
    }

    #[wasm_bindgen(getter)]
    pub fn results_index(&self) -> Option<usize> {
        self.0.results_index()
    }
}

/// A quiz gone through alone.
#[wasm_bindgen]
pub struct PracticeSession(Practice);

#[wasm_bindgen]
#[allow(missing_docs)]
impl PracticeSession {
    #[wasm_bindgen(constructor)]
    pub fn new(#[wasm_bindgen(unchecked_param_type = "Fuiz")] quiz: &JsValue) -> Self {
        let quiz = serde_json::from_str(&to_json(quiz)).unwrap_or_default();
        Self(Practice::new(&quiz, random().to_bits()))
    }

    #[wasm_bindgen(unchecked_return_type = "PracticeView")]
    pub fn view(&self) -> JsValue {
        object(&self.0.view())
    }

    pub fn answer(&mut self, #[wasm_bindgen(unchecked_param_type = "Answer")] answer: &JsValue) {
        if let Some(answer) = read::<Answer>(answer) {
            self.0.answer(answer);
        }
    }

    pub fn next(&mut self) {
        self.0.next();
    }

    pub fn start_over(&mut self) {
        self.0.start_over();
    }

    pub fn retry_missed(&mut self) {
        self.0.retry_missed();
    }
}
