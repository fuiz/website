//! Backup Cloudflare worker.

use backup::Backup;
use http_body_util::BodyExt;
use server_common::{Answer, login::Credentials};
use worker::*;

fn backup(env: &Env) -> Backup {
    let credentials = |cloud| {
        let var = |name| {
            let value = env.var(&format!("AUTH_{cloud}_{name}"));
            value.map_or_default(|value| value.to_string())
        };
        Credentials {
            id: var("ID"),
            secret: var("SECRET"),
            redirect_uri: var("REDIRECT_URI"),
        }
    };
    Backup::new(credentials("GOOGLE"), credentials("ONEDRIVE"))
}

/// Handles incoming fetch events.
///
/// # Errors
/// Returns a [`worker::Error`] if the request cannot be read.
#[event(fetch)]
pub async fn main(req: HttpRequest, env: Env, _ctx: Context) -> Result<Answer> {
    // Says it is set already on every request but the first
    let _ = console_log::init_with_level(log::Level::Warn);
    let (about, body) = req.into_parts();
    let body = body.collect().await?.to_bytes();
    Ok(backup(&env).answer(&http::Request::from_parts(about, body)).await)
}
