//! Everything a Fuiz of one's own needs besides the website, as one program: it runs the games,
//! holds their pictures, keeps the library, and backs up to Google Drive and OneDrive.

mod backup;
mod game;
mod images;
mod library;
mod pass_on;

use actix_web::{
    App, HttpServer,
    http::header,
    middleware::Logger,
    web::{self, Data, ServiceConfig},
};
use figment::{
    Figment,
    providers::{Env, Serialized},
};
use serde::{Deserialize, Serialize};

/// Read from environment variables.
#[derive(Debug, Clone, Serialize, Deserialize)]
struct Config {
    /// Hostname to bind to.
    hostname: String,
    /// Port to bind to.
    port: u16,
    /// The websites that may use this from another address. Empty lets all of them.
    allowed_origins: Vec<String>,
}

impl Default for Config {
    fn default() -> Self {
        Self {
            hostname: "0.0.0.0".into(),
            port: 8080,
            allowed_origins: Vec::new(),
        }
    }
}

fn config_figment() -> Figment {
    Figment::new()
        .merge(Serialized::defaults(Config::default()))
        .merge(Env::prefixed("FUIZ_"))
}

/// Where everything is. That is the same as on fuiz.org. Games and their pictures are also at the
/// root: installations from before this was one program send requests there.
fn routes(config: &mut ServiceConfig) {
    let hello = || web::get().to(|| async { "Hello World!" });
    config
        .service(web::scope("/api/game").route("/hello", hello()).configure(game::routes))
        .service(
            web::scope("/api/images")
                .route("/hello", hello())
                .configure(images::routes),
        )
        .configure(library::routes)
        .configure(backup::routes)
        .route("/hello", hello())
        .configure(game::routes)
        .configure(images::routes);
}

#[actix_web::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    pretty_env_logger::init();

    let arguments: Vec<_> = std::env::args().skip(1).collect();
    match arguments.iter().map(String::as_str).collect::<Vec<_>>()[..] {
        [] => serve().await,
        ["import-library", repository] => library::import::everything(repository.as_ref(), None).await,
        ["import-library", repository, limit] => {
            library::import::everything(repository.as_ref(), Some(limit.parse()?)).await
        }
        _ => Err("usage: fuiz-server [import-library <copy of its repository> [how many]]".into()),
    }
}

async fn serve() -> Result<(), Box<dyn std::error::Error>> {
    let Config {
        hostname,
        port,
        allowed_origins,
    } = config_figment().extract()?;
    let games = Data::new(game::Games::from_env()?);
    let images = Data::new(images::Images::from_env()?);
    let library = library::Library::from_env()?;
    let backup = Data::new(backup::from_env());

    actix_web::rt::spawn(images::Images::sweep(images.clone()));
    actix_web::rt::spawn(library.clone().work());
    let library = Data::new(library);

    HttpServer::new(move || {
        let mut cors = actix_cors::Cors::default()
            .allowed_methods(["GET", "POST"])
            .allowed_headers([header::AUTHORIZATION, header::ACCEPT, header::CONTENT_TYPE]);
        if allowed_origins.is_empty() {
            cors = cors.allow_any_origin();
        } else {
            for origin in &allowed_origins {
                cors = cors.allowed_origin(origin);
            }
        }

        App::new()
            .app_data(games.clone())
            .app_data(images.clone())
            .app_data(library.clone())
            .app_data(backup.clone())
            .configure(routes)
            .wrap(Logger::default())
            .wrap(cors)
    })
    .bind((hostname, port))?
    .run()
    .await?;

    Ok(())
}

#[cfg(test)]
#[allow(clippy::result_large_err)]
mod tests {
    use super::*;
    use std::sync::Arc;

    use actix_web::test::{TestRequest, call_service, init_service};

    #[test]
    fn config_defaults() {
        figment::Jail::expect_with(|_| {
            let config: Config = config_figment().extract()?;
            assert_eq!(config.hostname, "0.0.0.0");
            assert_eq!(config.port, 8080);
            assert_eq!(config.allowed_origins, [] as [String; 0]);
            Ok(())
        });
    }

    #[test]
    fn config_from_env() {
        figment::Jail::expect_with(|jail| {
            jail.set_env("FUIZ_HOSTNAME", "127.0.0.1");
            jail.set_env("FUIZ_PORT", "9000");
            jail.set_env("FUIZ_ALLOWED_ORIGINS", r#"["https://fuiz.org","https://example.com"]"#);

            let config: Config = config_figment().extract()?;
            assert_eq!(config.hostname, "127.0.0.1");
            assert_eq!(config.port, 9000);
            assert_eq!(config.allowed_origins, ["https://fuiz.org", "https://example.com"]);
            Ok(())
        });
    }

    #[actix_web::test]
    async fn everything_is_in_its_place_and_at_the_root() {
        // The table of every possible game is too big for a test's own stack.
        let games = std::thread::Builder::new()
            .stack_size(64 << 20)
            .spawn(|| Arc::new(game::Games::from_env().unwrap()))
            .unwrap()
            .join()
            .unwrap();
        let games = Data::from(games);
        let app = init_service(App::new().app_data(games).configure(routes)).await;
        for path in [
            "/hello",
            "/api/game/hello",
            "/api/images/hello",
            "/alive/12345",
            "/api/game/alive/12345",
        ] {
            let request = TestRequest::get().uri(path).to_request();
            assert!(call_service(&app, request).await.status().is_success(), "{path}");
        }
        // Only what sends a picture gets further than being told so
        for path in ["/upload", "/api/images/upload", "/thumbnail", "/api/images/thumbnail"] {
            let request = TestRequest::post().uri(path).to_request();
            assert_ne!(call_service(&app, request).await.status(), 404, "{path}");
        }
        let request = TestRequest::get().uri("/api/images/alive/12345").to_request();
        assert_eq!(call_service(&app, request).await.status(), 404);
    }
}
