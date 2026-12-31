//! Every message that was ever sent has to be understood still.
//!
//! A page stays open while the server is updated, so what one of them says today is heard by
//! the other in a later version. `messages/` has one of everything from each version that
//! changed what is said. Don't edit those files. To add today's, run this in `client/`:
//!
//! ```bash
//! RECORD=2027-01-31 cargo test --release --test games -- --ignored
//! ```

use std::{fs, path::Path};

use fuiz_protocol::{IncomingMessage, SyncMessage, UpdateMessage};
use serde::{Serialize, de::DeserializeOwned};
use serde_json::{Value, json};

/// Whether nothing of what was said got lost. New fields may have come with it.
fn has_all(heard: &Value, said: &Value) -> bool {
    match (heard, said) {
        (Value::Object(heard), Value::Object(said)) => said.iter().all(|(name, value)| {
            // Nothing can be left out as well
            heard.get(name).map_or(value.is_null(), |heard| has_all(heard, value))
        }),
        (Value::Array(heard), Value::Array(said)) => {
            heard.len() == said.len() && heard.iter().zip(said).all(|(heard, said)| has_all(heard, said))
        }
        (Value::Number(heard), Value::Number(said)) => heard.as_f64() == said.as_f64(),
        _ => heard == said,
    }
}

fn understands<T: Serialize + DeserializeOwned>(said: &Value) -> bool {
    serde_json::from_value::<T>(said.clone()).is_ok_and(|heard| has_all(&serde_json::to_value(heard).unwrap(), said))
}

fn recorded(from: &str) -> Vec<Value> {
    let folder = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/messages");
    let messages: Vec<Value> = fs::read_dir(folder)
        .unwrap()
        .map(|file| file.unwrap().path())
        .filter(|path| path.to_string_lossy().ends_with(from))
        .flat_map(|path| {
            let lines = fs::read_to_string(path).unwrap();
            lines
                .lines()
                .map(|line| serde_json::from_str(line).unwrap())
                .collect::<Vec<_>>()
        })
        .collect();
    assert!(messages.len() > 10);
    messages
}

#[test]
fn by_apps() {
    type Sync = SyncMessage<String, Value, Value>;
    type Update = UpdateMessage<String, Value, Value>;

    for said in recorded("from-server.jsonl") {
        assert!(understands::<Sync>(&said) || understands::<Update>(&said), "{said}");
    }
}

#[test]
fn by_the_server() {
    for said in recorded("from-apps.jsonl") {
        assert!(understands::<IncomingMessage>(&said), "{said}");
    }
}

#[test]
fn even_when_a_part_of_it_is_new() {
    use fuiz_protocol::{
        game::JoinError,
        slides::{self, poll},
    };

    let heard: poll::SyncMessage<String> = serde_json::from_value(json!({ "QuestionAnnouncement": {
        "index": 0, "count": 1, "question": "?", "duration": null, "mood": "festive",
        "media": { "Hologram": { "id": "a" } },
    } }))
    .unwrap();
    assert!(matches!(
        heard,
        poll::SyncMessage::QuestionAnnouncement(slides::Question { media: None, .. })
    ));
    assert_eq!(
        serde_json::from_value::<JoinError>(json!("Asleep")).unwrap(),
        JoinError::Other
    );
}
