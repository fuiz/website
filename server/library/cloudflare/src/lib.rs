//! Library Cloudflare worker.

mod cloudflare;

use cloudflare::Cloudflare;
use futures_util::future::join_all;
use http_body_util::BodyExt;
use library::{Library, Task};
use server_common::Answer;
use worker::*;

/// Says it is set already whenever this isn't the first thing the Worker does.
fn log_to_console() {
    let _ = console_log::init_with_level(log::Level::Warn);
}

fn library(env: &Env, cloudflare: Cloudflare) -> Library<Cloudflare> {
    Library::new(cloudflare, |name| {
        env.var(name).map_or_default(|value| value.to_string())
    })
}

/// Handles incoming fetch events.
///
/// # Errors
/// Returns a [`worker::Error`] if the request cannot be read.
#[event(fetch)]
pub async fn main(req: HttpRequest, env: Env, ctx: Context) -> Result<Answer> {
    log_to_console();
    let (about, body) = req.into_parts();
    let body = body.collect().await?.to_bytes();
    let cloudflare = Cloudflare::new(env.clone(), move |work| ctx.wait_until(work));
    let request = http::Request::from_parts(about, body);
    Ok(library(&env, cloudflare).answer(&request).await)
}

/// Does what waits in the queue. What fails is tried again later, a few times.
///
/// # Errors
/// Never: one that fails leaves the others alone.
#[event(queue)]
pub async fn queue(batch: MessageBatch<Task>, env: Env, ctx: Context) -> Result<()> {
    log_to_console();
    let library = library(&env, Cloudflare::new(env.clone(), move |work| ctx.wait_until(work)));
    let work = batch.iter().map(async |message| {
        let message = match message {
            Ok(message) => message,
            Err(error) => return log::error!("Something in the queue makes no sense: {error}"),
        };
        let Err(error) = library.run(message.body().clone()).await else {
            return message.ack();
        };
        log::error!("Something for the library failed: {error}");
        let wait = error.wait().as_secs();
        let wait = u32::try_from(wait).unwrap_or(u32::MAX);
        let again = QueueRetryOptionsBuilder::new().with_delay_seconds(wait).build();
        message.retry_with_options(&again);
    });
    join_all(work).await;
    Ok(())
}

/// Looks through the whole repository once a day, in case something was missed.
#[event(scheduled)]
pub async fn scheduled(_event: ScheduledEvent, env: Env, ctx: ScheduleContext) {
    log_to_console();
    let library = library(&env, Cloudflare::new(env.clone(), move |work| ctx.wait_until(work)));
    if let Err(error) = library.sync_everything(false).await {
        log::error!("The full sync didn't start: {error}");
    }
}
