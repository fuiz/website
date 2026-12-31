//! Looks things up in the library, and finds free pictures.

use std::{fmt::Display, path::PathBuf};

use ::library::{images, pictures};
use actix_web::{
    HttpRequest, HttpResponse,
    http::{StatusCode, header},
    web::{self, Data, Path, ServiceConfig},
};
use figment::{
    Figment,
    providers::{Env, Serialized},
};
use fuiz_protocol::library::Offers;
use serde::{Deserialize, Serialize};
use store::{Files, Notes, Rows};

mod store;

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

/// The library there is, and a search for pictures if this has an account for that.
pub struct Library {
    rows: Rows,
    files: Files,
    pictures: Option<pictures::Pictures>,
    notes: Notes,
}

impl Library {
    pub fn from_env() -> Result<Self, Box<dyn std::error::Error>> {
        let config: Config = config_figment().extract()?;
        let var = |name| std::env::var(name).unwrap_or_default();
        Ok(Self {
            rows: Rows::open(&config.database)?,
            files: Files(config.storage_dir),
            pictures: pictures::Pictures::new(var("OPENVERSE_CLIENT_ID"), var("OPENVERSE_CLIENT_SECRET")),
            notes: Notes::default(),
        })
    }
}

/// What this answers to.
pub fn routes(config: &mut ServiceConfig) {
    let get = web::get;
    config
        .service(
            web::scope("/api/library")
                .route("/offers", get().to(offers))
                .route("/browse", get().to(browse))
                .route("/more", get().to(more))
                .route("/ready-made", get().to(ready_made))
                .route("/quiz/{id}", get().to(quiz))
                .route("/quiz/{id}/questions", get().to(questions))
                .route("/image/{id}/{file}", get().to(image))
                .route("/thumbnail/{id}", get().to(thumbnail)),
        )
        .route("/api/pictures", get().to(search_pictures))
        .route("/api/pictures/token", web::post().to(bring_token));
}

type Answer = Result<HttpResponse, actix_web::Error>;

fn failed(error: impl Display) -> actix_web::Error {
    log::error!("The library couldn't be read: {error}");
    actix_web::error::ErrorInternalServerError("The library couldn't be read")
}

fn not_found() -> actix_web::Error {
    actix_web::error::ErrorNotFound("Not found")
}

async fn offers(library: Data<Library>) -> Answer {
    Ok(HttpResponse::Ok().json(Offers {
        library: ::library::exists(&library.rows).await.map_err(failed)?,
        pictures: library.pictures.is_some(),
    }))
}

async fn browse(library: Data<Library>, request: HttpRequest) -> Answer {
    let listing = ::library::browse(&library.rows, request.query_string()).await;
    Ok(HttpResponse::Ok().json(listing.map_err(failed)?))
}

async fn more(library: Data<Library>, request: HttpRequest) -> Answer {
    let page = ::library::more(&library.rows, request.query_string()).await;
    Ok(HttpResponse::Ok().json(page.map_err(failed)?))
}

async fn ready_made(library: Data<Library>, request: HttpRequest) -> Answer {
    let quizzes = ::library::ready_made(&library.rows, request.query_string()).await;
    Ok(HttpResponse::Ok().json(quizzes.map_err(failed)?))
}

async fn quiz(library: Data<Library>, id: Path<String>) -> Answer {
    let quiz = ::library::quiz(&library.rows, &id).await.map_err(failed)?;
    Ok(HttpResponse::Ok().json(quiz.ok_or_else(not_found)?))
}

async fn questions(library: Data<Library>, id: Path<String>) -> Answer {
    let key = ::library::questions_key(&id).ok_or_else(not_found)?;
    let questions = library.files.questions(key).await.ok_or_else(not_found)?;
    Ok(HttpResponse::Ok()
        .content_type(header::ContentType::json())
        .body(questions))
}

async fn image(library: Data<Library>, path: Path<(String, String)>, request: HttpRequest) -> Answer {
    let (id, file) = path.into_inner();
    let key = images::key(&id, &file).ok_or_else(not_found)?;
    let picture = library.files.picture(&key).await.ok_or_else(not_found)?;
    Ok(HttpResponse::Ok()
        .content_type(images::content_type(&file))
        .insert_header((header::CACHE_CONTROL, images::cache_control(request.query_string())))
        .insert_header((header::X_CONTENT_TYPE_OPTIONS, "nosniff"))
        .body(picture))
}

/// Sends links from before pictures were stored apart to where they are.
async fn thumbnail(library: Data<Library>, id: Path<String>) -> Answer {
    let quiz = ::library::quiz(&library.rows, &id).await.map_err(failed)?;
    let thumbnail = quiz.and_then(|quiz| quiz.thumbnail).ok_or_else(not_found)?;
    Ok(HttpResponse::MovedPermanently()
        .insert_header((header::LOCATION, thumbnail))
        .finish())
}

/// What went wrong with pictures, in HTTP.
fn no_pictures(error: &pictures::Error) -> actix_web::Error {
    if let pictures::Error::Unreachable(error) = error {
        log::error!("Failed to search for pictures: {error}");
    }
    let status = StatusCode::from_u16(error.status_code()).unwrap_or(StatusCode::INTERNAL_SERVER_ERROR);
    actix_web::error::InternalError::new("No pictures", status).into()
}

async fn search_pictures(library: Data<Library>, request: HttpRequest) -> Answer {
    let pictures = library.pictures.as_ref().ok_or_else(not_found)?;
    // The searches there are in a day are for this site
    let from = request.headers().get("sec-fetch-site");
    if from.is_some_and(|from| from == "cross-site") {
        return Err(not_found());
    }
    let found = pictures.search(&library.notes, request.query_string()).await;
    Ok(HttpResponse::Ok()
        .insert_header((header::CACHE_CONTROL, pictures::CACHE_CONTROL))
        .json(found.map_err(|error| no_pictures(&error))?))
}

async fn bring_token(library: Data<Library>, request: HttpRequest, body: web::Bytes) -> Answer {
    let pictures = library.pictures.as_ref().ok_or_else(not_found)?;
    let authorization = request.headers().get(header::AUTHORIZATION);
    let authorization = authorization.and_then(|value| value.to_str().ok()).unwrap_or_default();
    let brought = pictures.bring(&library.notes, authorization, &body).await;
    brought.map_err(|error| no_pictures(&error))?;
    Ok(HttpResponse::NoContent().finish())
}

#[cfg(test)]
#[allow(clippy::result_large_err)]
mod tests {
    use actix_web::{
        App,
        dev::ServiceResponse,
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
    async fn a_quiz_is_found_with_its_questions_and_its_picture() {
        let dir = std::env::temp_dir().join(format!("library-test-{}", std::process::id()));
        std::fs::create_dir_all(dir.join("binary/library/one")).unwrap();
        std::fs::write(dir.join("one.json"), r#"{"config":{}}"#).unwrap();
        std::fs::write(dir.join("binary/library/one/a.webp"), "picture").unwrap();
        let library = Library {
            rows: Rows::with(
                "INSERT INTO fuizzes (id, storage_id, title, author, language, slides_count, thumbnail_file, \
                git_commit_sha) VALUES ('one', 'one', 'Volcanoes', 'Someone', 'en', 3, 'a.webp', 'v1')",
            ),
            files: Files(dir.clone()),
            pictures: None,
            notes: Notes::default(),
        };
        let app = init_service(App::new().app_data(Data::new(library)).configure(routes)).await;
        let get = async |path: &str| call_service(&app, TestRequest::get().uri(path).to_request()).await;

        let header =
            |response: &ServiceResponse, name| response.headers().get(name).unwrap().to_str().unwrap().to_owned();

        let listing: serde_json::Value = read_body_json(get("/api/library/browse?q=volcano").await).await;
        let image = "/api/library/image/one/a.webp?v=v1";
        assert_eq!(listing["results"][0]["thumbnail"], image);
        let quiz: serde_json::Value = read_body_json(get("/api/library/quiz/one").await).await;
        assert_eq!(quiz, listing["results"][0]);

        let questions = get("/api/library/quiz/one/questions").await;
        assert_eq!(header(&questions, "content-type"), "application/json");
        assert_eq!(read_body(questions).await, r#"{"config":{}}"#);

        let picture = get(image).await;
        assert_eq!(header(&picture, "content-type"), "image/webp");
        assert!(header(&picture, "cache-control").contains("immutable"));
        assert_eq!(read_body(picture).await, "picture");
        assert_eq!(header(&get("/api/library/thumbnail/one").await, "location"), image);

        let offers: Offers = read_body_json(get("/api/library/offers").await).await;
        assert_eq!(
            offers,
            Offers {
                library: true,
                pictures: false
            }
        );

        for path in [
            "/api/library/quiz/two",
            "/api/library/quiz/two/questions",
            "/api/library/quiz/..%2Fone/questions",
            "/api/library/image/one/b.webp",
            "/api/library/thumbnail/two",
            "/api/pictures?q=sun",
        ] {
            assert_eq!(get(path).await.status(), 404, "{path}");
        }
        std::fs::remove_dir_all(dir).unwrap();
    }
}
