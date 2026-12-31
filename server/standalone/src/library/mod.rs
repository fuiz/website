//! Looks things up in the library, publishes to it, and keeps it like its repository.

use std::path::PathBuf;

use ::library::PLACES;
use actix_web::{
    HttpRequest, HttpResponse,
    web::{self, Bytes, Data, PayloadConfig, ServiceConfig},
};
use computer::{Computer, Model};
use figment::{
    Figment,
    providers::{Env, Serialized},
};
use serde::{Deserialize, Serialize};

use crate::pass_on;

mod computer;
pub mod import;

/// Larger than anything the library takes, so that it can say so itself.
const MAX_SIZE: usize = 26 << 20;

/// Read from environment variables.
#[derive(Debug, Clone, Serialize, Deserialize)]
struct Config {
    /// The SQLite file with what is said of each quiz.
    database: PathBuf,
    /// Where their questions and pictures are.
    storage_dir: PathBuf,
}

impl Default for Config {
    fn default() -> Self {
        Self {
            database: PathBuf::from("./library-data/fuiz.db"),
            storage_dir: PathBuf::from("./library-data/storage"),
        }
    }
}

fn config_figment() -> Figment {
    Figment::new()
        .merge(Serialized::defaults(Config::default()))
        .merge(Env::prefixed("LIBRARY_"))
}

fn var(name: &str) -> String {
    std::env::var(name).unwrap_or_default()
}

fn computer() -> Result<Computer, Box<dyn std::error::Error>> {
    let config: Config = config_figment().extract()?;
    let model = Model::new(var("OPENAI_BASE_URL"), var("OPENAI_API_KEY"), var("AI_MODEL"));
    Computer::new(&config.database, config.storage_dir, model)
}

/// The library there is on this computer.
#[derive(Clone)]
pub struct Library {
    library: ::library::Library<Computer>,
    computer: Computer,
}

impl Library {
    fn new(computer: Computer, var: impl Fn(&str) -> String) -> Self {
        Self {
            library: ::library::Library::new(computer.clone(), var),
            computer,
        }
    }

    pub fn from_env() -> Result<Self, Box<dyn std::error::Error>> {
        Ok(Self::new(computer()?, var))
    }

    /// Does what waits to be done, for as long as the server runs.
    pub async fn work(self) {
        self.computer.work(async |task| self.library.run(task).await).await;
    }
}

/// What this answers to.
pub fn routes(config: &mut ServiceConfig) {
    for place in PLACES {
        config.service(
            web::scope(place)
                .app_data(PayloadConfig::new(MAX_SIZE))
                .default_service(web::to(answer)),
        );
    }
}

async fn answer(library: Data<Library>, request: HttpRequest, body: Bytes) -> actix_web::Result<HttpResponse> {
    let request = pass_on::request(&request, body)?;
    pass_on::answer(library.library.answer(&request).await)
}

#[cfg(test)]
#[allow(clippy::result_large_err)]
mod tests {
    use actix_web::{
        App,
        test::{TestRequest, call_service, init_service, read_body, read_body_json},
    };

    use super::*;

    #[test]
    fn config_from_env() {
        figment::Jail::expect_with(|jail| {
            jail.set_env("LIBRARY_DATABASE", "/library/fuiz.db");
            let config: Config = config_figment().extract()?;
            assert_eq!(config.database, PathBuf::from("/library/fuiz.db"));
            assert_eq!(config.storage_dir, PathBuf::from("./library-data/storage"));
            Ok(())
        });
    }

    #[actix_web::test]
    async fn requests_and_answers_are_passed_on() {
        let dir = std::env::temp_dir().join(format!("library-routes-{}", std::process::id()));
        let computer = Computer::new(&dir.join("fuiz.db"), dir.join("storage"), None).unwrap();
        let library = Library::new(computer, |_| String::new());
        let app = init_service(App::new().app_data(Data::new(library)).configure(routes)).await;

        let quiz = r#"{"title":"Mine","slides":[]}"#;
        let share = TestRequest::post().uri("/api/share").set_payload(quiz).to_request();
        let id: String = read_body_json(call_service(&app, share).await).await;
        let shared = TestRequest::get().uri(&format!("/api/share/{id}")).to_request();
        assert_eq!(read_body(call_service(&app, shared).await).await, quiz);

        for (path, status) in [
            ("/api/library/offers", 200),
            ("/api/library/browse?q=sun", 200),
            ("/api/library/quiz/one", 404),
            ("/api/git/account", 401),
            ("/api/pictures?q=sun", 404),
        ] {
            let request = TestRequest::get().uri(path).to_request();
            assert_eq!(call_service(&app, request).await.status(), status, "{path}");
        }
        std::fs::remove_dir_all(dir).unwrap();
    }
}
