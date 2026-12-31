//! Fuiz game Cloudflare worker.

mod game;
mod game_manager;
mod journal;
mod tick;

use garde::Validate;
use serde::{Deserialize, Serialize};
use serde_json::json;
use wasm_bindgen_futures::wasm_bindgen::JsValue;
use worker::*;

/// A game manager durable object instance reference.
#[derive(Serialize, Deserialize)]
pub struct GameManagerInstance {
    /// The durable object ID.
    pub id: String,
    /// When the instance was created.
    pub created_at: chrono::DateTime<chrono::Utc>,
}

async fn fetch_instance(env: &Env, game_id: &str) -> Result<GameManagerInstance> {
    let game_manager = env
        .durable_object("GAME_MANAGER")?
        .id_from_name("default")?
        .get_stub()?;

    let mut response = game_manager
        .fetch_with_str(&format!("https://example.com/{game_id}"))
        .await?;

    let game_manager_instance = response.json().await?;

    Ok(game_manager_instance)
}

async fn start_instance(env: &Env, game_manager_instance: &GameManagerInstance) -> Result<String> {
    let request = Request::new_with_init(
        "http://example.com",
        &RequestInit {
            method: Method::Post,
            headers: {
                let headers = Headers::new();
                headers.append("content-type", "application/json")?;
                headers
            },
            body: Some(JsValue::from_str(&serde_json::to_string(&game_manager_instance)?)),
            ..RequestInit::default()
        },
    )?;

    let game_manager = env
        .durable_object("GAME_MANAGER")?
        .id_from_name("default")?
        .get_stub()?;

    let mut response = game_manager
        .fetch_with_request(request)
        .await
        .map_err(|e| Error::RustError(e.to_string()))?;

    let game_id = response.json().await?;

    Ok(game_id)
}

/// Creates a game from a validated quiz and options, returning its code and the host's watcher id.
async fn add(mut req: Request, ctx: RouteContext<()>) -> Result<Response> {
    let game_request = match req.json::<game::GameRequest>().await {
        Ok(game_request) => game_request,
        Err(e) => {
            console_error!("Error parsing request: {:?}", e);
            return Response::error(format!("Invalid request: {e}"), 400);
        }
    };

    let settings = fuiz::settings::Settings::default();
    if let Err(e) = game_request.validate_with(&settings) {
        return Response::error(e.to_string(), 400);
    }

    let games = ctx.durable_object("GAME")?;
    let internal_id = games.unique_id()?;

    let game_manager_instance = GameManagerInstance {
        id: internal_id.to_string(),
        created_at: chrono::Utc::now(),
    };

    let game_id = start_instance(&ctx.env, &game_manager_instance).await.map_err(|e| {
        console_error!("Error storing game instance: {:?}", e);
        Error::RustError("Failed to store game instance".to_string())
    })?;

    let stub = internal_id.get_stub()?;

    let watcher_id = stub
        .fetch_with_request(Request::new_with_init(
            "http://example.com/add",
            &RequestInit {
                method: Method::Post,
                body: Some(JsValue::from_str(
                    &serde_json::to_string(&game_request).expect("serializer failed"),
                )),
                headers: {
                    let headers = Headers::new();
                    headers.append("content-type", "application/json")?;
                    headers
                },
                ..Default::default()
            },
        )?)
        .await
        .map_err(|e| {
            console_error!("Error creating game: {:?}", e);
            Error::RustError("Failed to create game".to_string())
        })?
        .text()
        .await
        .map_err(|e| {
            console_error!("Error fetching watcher ID: {:?}", e);
            Error::RustError("Failed to fetch watcher ID".to_string())
        })?;

    Response::from_json(&json!({
        "watcher_id": watcher_id,
        "game_id": game_id
    }))
}

/// The game with the code in the address, if there is one.
async fn find_game(ctx: &RouteContext<()>) -> Result<Option<Stub>> {
    let Some(code) = ctx.param("gameid") else {
        return Ok(None);
    };
    let Ok(instance) = fetch_instance(&ctx.env, code).await else {
        return Ok(None);
    };
    let stub = ctx.durable_object("GAME")?.id_from_string(&instance.id)?.get_stub()?;
    Ok(Some(stub))
}

/// Opens the websocket a host or player plays a game over.
async fn watch(req: Request, ctx: RouteContext<()>) -> Result<Response> {
    match find_game(&ctx).await? {
        Some(game) => game.fetch_with_request(req).await,
        None => Response::error("Not Found", 404),
    }
}

/// Whether a game with this code is still going on.
async fn alive(_req: Request, ctx: RouteContext<()>) -> Result<Response> {
    match find_game(&ctx).await? {
        Some(game) => game.fetch_with_str("http://example.com/alive").await,
        None => Response::ok("false"),
    }
}

/// Where this is: at the site's own address, and still at the root of api.fuiz.org.
const PLACES: [&str; 2] = ["/api/game", ""];

#[event(fetch)]
async fn fetch(req: Request, env: Env, _ctx: Context) -> Result<Response> {
    let mut router = Router::new();
    for place in PLACES {
        router = router
            .get(&format!("{place}/hello"), |_, _| Response::ok("Hello World!"))
            .post_async(&format!("{place}/add"), add)
            .options(&format!("{place}/add"), |_, _| Response::ok(""))
            .get_async(&format!("{place}/watch/:gameid/:watcherid"), watch)
            .get_async(&format!("{place}/watch/:gameid/"), watch)
            .get_async(&format!("{place}/alive/:gameid"), alive);
    }

    router.run(req, env).await?.with_cors(
        &Cors::default()
            .with_max_age(86400)
            .with_allowed_headers(["*"])
            .with_origins(vec!["https://fuiz.org"])
            .with_methods(vec![Method::Get, Method::Post, Method::Options]),
    )
}
