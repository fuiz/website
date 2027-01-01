//! What the website loads. Updates come out, and answers go in, as plain JavaScript objects of the
//! types that `build.sh` writes down. Something of another type is a mistake in the website, and
//! throws an error that says what is wrong with it.

use serde::{Serialize, de::DeserializeOwned};
use wasm_bindgen::prelude::*;

use crate::{Connection, Happened, Host, Past, Player, Practice, Role, read_quiz, view::Answer};

#[wasm_bindgen(typescript_custom_section)]
const TYPES: &str = "import type { Answer, Fuiz, Happened, HostUpdate, PlayerUpdate, PracticeUpdate, PracticeView, Todo } from './types';";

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
    from_json(&serde_json::to_string(value).expect("there is nothing in these that JSON can't have"))
}

/// What an object stands for.
fn read<T: DeserializeOwned>(value: &JsValue) -> Result<T, JsError> {
    let value: serde_json::Value = serde_json::from_str(&to_json(value))?;
    Ok(T::deserialize(value)?)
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
    pub fn tell(
        &mut self,
        #[wasm_bindgen(unchecked_param_type = "Happened")] what: &JsValue,
        now: f64,
    ) -> Result<JsValue, JsError> {
        Ok(object(&self.0.tell(read::<Happened>(what)?, now)))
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
    pub fn answer(
        &mut self,
        #[wasm_bindgen(unchecked_param_type = "Answer")] answer: &JsValue,
        now: f64,
    ) -> Result<JsValue, JsError> {
        Ok(object(&self.0.answer(read::<Answer>(answer)?, now)))
    }

    #[wasm_bindgen(unchecked_return_type = "PlayerUpdate")]
    pub fn choose_name(&mut self, name: &str) -> JsValue {
        object(&self.0.choose_name(name))
    }

    #[wasm_bindgen(unchecked_return_type = "PlayerUpdate")]
    pub fn search_teammate(&self, query: &str) -> JsValue {
        object(&self.0.search_teammate(query))
    }

    #[wasm_bindgen(unchecked_return_type = "PlayerUpdate")]
    pub fn deselect_teammate(&self, name: &str) -> JsValue {
        object(&self.0.deselect_teammate(name))
    }

    pub fn reconnect(&mut self) {
        self.0.reconnect();
    }

    pub fn doubt_answer(&mut self, now: f64) {
        self.0.doubt_answer(now);
    }

    #[wasm_bindgen(unchecked_return_type = "PlayerUpdate")]
    pub fn give_up(&mut self) -> JsValue {
        object(&self.0.give_up())
    }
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

    #[wasm_bindgen(unchecked_return_type = "HostUpdate")]
    pub fn reconnect(&mut self) -> JsValue {
        object(&self.0.reconnect())
    }

    #[wasm_bindgen(unchecked_return_type = "HostUpdate")]
    pub fn next(&mut self) -> JsValue {
        object(&self.0.next())
    }

    #[wasm_bindgen(unchecked_return_type = "HostUpdate")]
    pub fn request_responses(&mut self) -> JsValue {
        object(&self.0.request_responses())
    }

    #[wasm_bindgen(unchecked_return_type = "HostUpdate")]
    pub fn request_team_rosters(&self) -> JsValue {
        object(&self.0.request_team_rosters())
    }

    #[wasm_bindgen(unchecked_return_type = "HostUpdate")]
    pub fn end(&self) -> JsValue {
        object(&self.0.end())
    }

    #[wasm_bindgen(unchecked_return_type = "HostUpdate")]
    pub fn lock(&self, locked: bool) -> JsValue {
        object(&self.0.lock(locked))
    }

    #[wasm_bindgen(unchecked_return_type = "HostUpdate")]
    pub fn kick(&self, name: &str) -> JsValue {
        object(&self.0.kick(name))
    }

    #[wasm_bindgen(unchecked_return_type = "HostUpdate")]
    pub fn auto_advance(&self, running: bool) -> JsValue {
        object(&self.0.auto_advance(running))
    }
}

/// A quiz gone through alone.
#[wasm_bindgen]
pub struct PracticeSession(Practice);

#[wasm_bindgen]
#[allow(missing_docs)]
impl PracticeSession {
    #[wasm_bindgen(constructor)]
    pub fn new(#[wasm_bindgen(unchecked_param_type = "Fuiz")] quiz: &JsValue) -> Result<Self, JsError> {
        Ok(Self(Practice::new(read_quiz(&to_json(quiz))?, random().to_bits())))
    }

    #[wasm_bindgen(unchecked_return_type = "PracticeView")]
    pub fn view(&self) -> JsValue {
        object(&self.0.view())
    }

    #[wasm_bindgen(unchecked_return_type = "PracticeUpdate")]
    pub fn answer(
        &mut self,
        #[wasm_bindgen(unchecked_param_type = "Answer")] answer: &JsValue,
    ) -> Result<JsValue, JsError> {
        Ok(object(&self.0.answer(read::<Answer>(answer)?)))
    }

    #[wasm_bindgen(unchecked_return_type = "PracticeUpdate")]
    pub fn next(&mut self) -> JsValue {
        object(&self.0.next())
    }

    #[wasm_bindgen(unchecked_return_type = "PracticeUpdate")]
    pub fn start_over(&mut self) -> JsValue {
        object(&self.0.start_over())
    }

    #[wasm_bindgen(unchecked_return_type = "PracticeUpdate")]
    pub fn retry_missed(&mut self) -> JsValue {
        object(&self.0.retry_missed())
    }
}
