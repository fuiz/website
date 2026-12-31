//! Backup Cloudflare worker.

use backup::Backup;
use http_body_util::BodyExt;
use server_common::{Answer, login::Credentials};
use worker::*;

fn backup(env: &Env) -> Backup {
    let var = |name| env.var(name).map_or_default(|value| value.to_string());
    Backup::new(Credentials {
        id: var("AUTH_GOOGLE_ID"),
        secret: var("AUTH_GOOGLE_SECRET"),
        redirect_uri: var("AUTH_GOOGLE_REDIRECT_URI"),
    })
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
