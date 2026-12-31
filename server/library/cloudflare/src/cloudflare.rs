//! What Cloudflare does for the library: its rows are in D1, its files in R2, its notes in KV, and
//! what waits to be done is in a queue.

use std::{io, rc::Rc, time::Duration};

use bytes::Bytes;
use futures_util::{TryStreamExt, future::LocalBoxFuture};
use library::{Broken, Host, Statement, Task, Value};
use serde::{Deserialize, Serialize, de::DeserializeOwned};
use server_common::Body;
use worker::{D1PreparedStatement, Delay, Env, HttpMetadata, MessageBuilder, QueueContentType, wasm_bindgen::JsValue};

const MODEL: &str = "@cf/openai/gpt-oss-20b";

/// The queue takes no more at once.
const QUEUED_AT_ONCE: usize = 100;

type Work = LocalBoxFuture<'static, ()>;

/// See the top.
#[derive(Clone)]
pub struct Cloudflare {
    env: Env,
    /// Keeps the Worker going until some work is done
    keep_going: Rc<dyn Fn(Work)>,
}

impl Cloudflare {
    pub fn new(env: Env, keep_going: impl Fn(Work) + 'static) -> Self {
        Self {
            env,
            keep_going: Rc::new(keep_going),
        }
    }

    fn prepare(&self, statement: Statement) -> worker::Result<D1PreparedStatement> {
        let values = statement.values.into_iter().map(|value| match value {
            Value::Null => JsValue::NULL,
            Value::Text(text) => text.into(),
            Value::Number(number) => number.into(),
        });
        let database = self.env.d1("DATABASE")?;
        database.prepare(statement.sql).bind(&values.collect::<Vec<_>>())
    }

    async fn read(&self, name: &str) -> worker::Result<Option<Body>> {
        let Some(object) = self.env.bucket("BUCKET")?.get(name).execute().await? else {
            return Ok(None);
        };
        let Some(body) = object.body() else {
            return Ok(None);
        };
        let stream = body.stream()?.map_ok(Bytes::from);
        let stream = stream.map_err(|error| io::Error::other(error.to_string()));
        Ok(Some(Body::Stream(Box::pin(stream))))
    }

    async fn ask(&self, instructions: &str, about: &str) -> worker::Result<Option<String>> {
        let question = Question {
            instructions,
            input: about,
            text: Text {
                format: Format {
                    kind: "json_schema",
                    name: "output",
                    schema: List {
                        kind: "array",
                        items: Item { kind: "string" },
                    },
                },
            },
        };
        let answer: Thought = self.env.ai("AI")?.run(MODEL, question).await?;
        // It thinks aloud before it answers
        let mut said = answer.output.into_iter().filter(|part| part.kind == "message");
        let said = said.next().and_then(|message| message.content).unwrap_or_default();
        let mut said = said.into_iter().filter(|content| content.kind == "output_text");
        Ok(said.next().and_then(|content| content.text))
    }
}

/// Where the kind of something is, in what the model is asked and what it says.
#[derive(Serialize)]
struct Question<'a> {
    instructions: &'a str,
    input: &'a str,
    text: Text,
}

#[derive(Serialize)]
struct Text {
    format: Format,
}

#[derive(Serialize)]
struct Format {
    #[serde(rename = "type")]
    kind: &'static str,
    name: &'static str,
    schema: List,
}

#[derive(Serialize)]
struct List {
    #[serde(rename = "type")]
    kind: &'static str,
    items: Item,
}

#[derive(Serialize)]
struct Item {
    #[serde(rename = "type")]
    kind: &'static str,
}

#[derive(Deserialize)]
struct Thought {
    output: Vec<Part>,
}

#[derive(Deserialize)]
struct Part {
    #[serde(rename = "type")]
    kind: String,
    content: Option<Vec<Content>>,
}

#[derive(Deserialize)]
struct Content {
    #[serde(rename = "type")]
    kind: String,
    text: Option<String>,
}

impl Host for Cloudflare {
    async fn rows<T: DeserializeOwned + Send + 'static>(&self, statement: Statement) -> Result<Vec<T>, Broken> {
        let found = self.prepare(statement).map_err(Broken::new)?.all().await;
        found.and_then(|found| found.results()).map_err(Broken::new)
    }

    async fn run(&self, statements: Vec<Statement>) -> Result<(), Broken> {
        if statements.is_empty() {
            return Ok(());
        }
        let statements = statements.into_iter().map(|statement| self.prepare(statement));
        let statements: Vec<_> = statements.collect::<worker::Result<_>>().map_err(Broken::new)?;
        let database = self.env.d1("DATABASE").map_err(Broken::new)?;
        database.batch(statements).await.map_err(Broken::new)?;
        Ok(())
    }

    async fn file(&self, name: &str) -> Result<Option<Body>, Broken> {
        self.read(name).await.map_err(Broken::new)
    }

    async fn store(&self, name: &str, bytes: Bytes, content_type: &'static str) -> Result<(), Broken> {
        let bucket = self.env.bucket("BUCKET").map_err(Broken::new)?;
        let about = HttpMetadata {
            content_type: Some(content_type.to_owned()),
            ..HttpMetadata::default()
        };
        let stored = bucket.put(name, bytes.to_vec()).http_metadata(about).execute().await;
        stored.map_err(Broken::new)?;
        Ok(())
    }

    async fn files(&self, start: &str) -> Result<Vec<String>, Broken> {
        let bucket = self.env.bucket("BUCKET").map_err(Broken::new)?;
        // Up to a thousand, which is more than a quiz has
        let found = bucket.list().prefix(start).execute().await.map_err(Broken::new)?;
        Ok(found.objects().iter().map(worker::Object::key).collect())
    }

    async fn remove(&self, name: &str) -> Result<(), Broken> {
        let bucket = self.env.bucket("BUCKET").map_err(Broken::new)?;
        bucket.delete(name).await.map_err(Broken::new)
    }

    async fn note(&self, name: &str) -> Result<Option<String>, Broken> {
        let notes = self.env.kv("NOTES").map_err(Broken::new)?;
        notes.get(name).text().await.map_err(Broken::new)
    }

    async fn keep_note(&self, name: &str, text: String, seconds: u64) -> Result<(), Broken> {
        let notes = self.env.kv("NOTES").map_err(Broken::new)?;
        let note = notes.put(name, text).map_err(Broken::new)?;
        note.expiration_ttl(seconds).execute().await.map_err(Broken::new)
    }

    async fn later(&self, tasks: Vec<Task>) -> Result<(), Broken> {
        let queue = self.env.queue("TASKS").map_err(Broken::new)?;
        for tasks in tasks.chunks(QUEUED_AT_ONCE) {
            let messages = tasks.iter().map(|task| {
                let message = MessageBuilder::new(task.clone());
                message.content_type(QueueContentType::Json).build()
            });
            queue.send_batch(messages).await.map_err(Broken::new)?;
        }
        Ok(())
    }

    fn spawn(&self, work: Work) {
        (self.keep_going)(work);
    }

    async fn wait(&self, time: Duration) {
        Delay::from(time).await;
    }

    async fn think(&self, instructions: &str, about: &str) -> Option<String> {
        self.ask(instructions, about).await.unwrap_or_else(|error| {
            log::error!("The language model couldn't be asked: {error}");
            None
        })
    }

    async fn thumbnail(&self, picture: Bytes) -> Option<Bytes> {
        match corkboard::generate_thumbnail(&picture) {
            Ok(small) => Some(small.bytes.into()),
            Err(error) => {
                log::warn!("A picture couldn't be made smaller: {error}");
                None
            }
        }
    }
}
