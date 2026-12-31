//! Library Cloudflare worker.

use fuiz_protocol::library::Offers;
use library::{Statement, Value, images, pictures};
use serde::{Serialize, de::DeserializeOwned};
use worker::{wasm_bindgen::JsValue, *};

/// The rows of the library, in D1.
struct Rows(D1Database);

impl library::Database for Rows {
    type Error = Error;

    async fn rows<T: DeserializeOwned + Send + 'static>(&self, statement: Statement) -> Result<Vec<T>> {
        let values = statement.values.into_iter().map(|value| match value {
            Value::Text(text) => JsValue::from(text),
            Value::Number(number) => JsValue::from(number),
        });
        let prepared = self.0.prepare(statement.sql).bind(&values.collect::<Vec<_>>())?;
        prepared.all().await?.results()
    }
}

/// Notes in KV.
struct Notes(kv::KvStore);

impl library::Notes for Notes {
    async fn read(&self, name: &str) -> Option<String> {
        self.0.get(name).text().await.ok().flatten()
    }

    async fn write(&self, name: &str, text: String, seconds: u64) {
        let Ok(put) = self.0.put(name, text) else { return };
        if let Err(error) = put.expiration_ttl(seconds).execute().await {
            console_error!("Failed to write down {name}: {error}");
        }
    }
}

type Context = RouteContext<()>;

fn rows(ctx: &Context) -> Result<Rows> {
    Ok(Rows(ctx.env.d1("DATABASE")?))
}

fn notes(ctx: &Context) -> Result<Notes> {
    Ok(Notes(ctx.kv("NOTES")?))
}

/// The search for pictures, if there is an account for it.
fn pictures(ctx: &Context) -> Option<pictures::Pictures> {
    let id = ctx.var("OPENVERSE_CLIENT_ID").ok()?.to_string();
    let secret = ctx.secret("OPENVERSE_CLIENT_SECRET").ok()?.to_string();
    pictures::Pictures::new(id, secret)
}

fn not_found() -> Result<Response> {
    Response::error("Not found", 404)
}

/// What there is as JSON, or that there is nothing.
fn answer(found: Option<impl Serialize>) -> Result<Response> {
    found.map_or_else(not_found, |found| Response::from_json(&found))
}

/// What comes after the `?`.
fn asked(req: &Request) -> Result<String> {
    Ok(req.url()?.query().unwrap_or_default().to_owned())
}

async fn offers(_req: Request, ctx: Context) -> Result<Response> {
    Response::from_json(&Offers {
        library: library::exists(&rows(&ctx)?).await?,
        pictures: pictures(&ctx).is_some(),
    })
}

async fn browse(req: Request, ctx: Context) -> Result<Response> {
    Response::from_json(&library::browse(&rows(&ctx)?, &asked(&req)?).await?)
}

async fn more(req: Request, ctx: Context) -> Result<Response> {
    Response::from_json(&library::more(&rows(&ctx)?, &asked(&req)?).await?)
}

async fn ready_made(req: Request, ctx: Context) -> Result<Response> {
    Response::from_json(&library::ready_made(&rows(&ctx)?, &asked(&req)?).await?)
}

async fn quiz(_req: Request, ctx: Context) -> Result<Response> {
    let id = ctx.param("id").map_or("", String::as_str);
    answer(library::quiz(&rows(&ctx)?, id).await?)
}

async fn questions(_req: Request, ctx: Context) -> Result<Response> {
    let Some(key) = ctx.param("id").and_then(|id| library::questions_key(id)) else {
        return not_found();
    };
    let Some(body) = stored(&ctx, key).await? else {
        return not_found();
    };
    let headers = Headers::new();
    headers.set("content-type", "application/json")?;
    Ok(Response::from_body(body)?.with_headers(headers))
}

async fn image(req: Request, ctx: Context) -> Result<Response> {
    let (Some(id), Some(file)) = (ctx.param("id"), ctx.param("file")) else {
        return not_found();
    };
    let Some(key) = images::key(id, file) else {
        return not_found();
    };
    let Some(body) = stored(&ctx, &key).await? else {
        return not_found();
    };
    let headers = Headers::new();
    headers.set("content-type", images::content_type(file))?;
    headers.set("cache-control", images::cache_control(&asked(&req)?))?;
    headers.set("x-content-type-options", "nosniff")?;
    Ok(Response::from_body(body)?.with_headers(headers))
}

/// Something in R2, to be sent on as it comes in.
async fn stored(ctx: &Context, key: &str) -> Result<Option<ResponseBody>> {
    let object = ctx.bucket("BUCKET")?.get(key).execute().await?;
    let body = object.as_ref().and_then(Object::body);
    body.map(ObjectBody::response_body).transpose()
}

/// Sends links from before pictures were stored apart to where they are.
async fn thumbnail(req: Request, ctx: Context) -> Result<Response> {
    let id = ctx.param("id").map_or("", String::as_str);
    let quiz = library::quiz(&rows(&ctx)?, id).await?;
    match quiz.and_then(|quiz| quiz.thumbnail) {
        Some(thumbnail) => Response::redirect_with_status(req.url()?.join(&thumbnail)?, 301),
        None => not_found(),
    }
}

/// What went wrong with pictures, in HTTP.
fn no_pictures(error: &pictures::Error) -> Result<Response> {
    if let pictures::Error::Unreachable(error) = error {
        console_error!("Failed to search for pictures: {error}");
    }
    Response::error("No pictures", error.status_code())
}

async fn search_pictures(req: Request, ctx: Context) -> Result<Response> {
    // The searches there are in a day are for this site
    let is_ours = req.headers().get("sec-fetch-site")?.as_deref() != Some("cross-site");
    let Some(pictures) = pictures(&ctx).filter(|_| is_ours) else {
        return not_found();
    };
    match pictures.search(&notes(&ctx)?, &asked(&req)?).await {
        Ok(found) => {
            let headers = Headers::new();
            headers.set("content-type", "application/json")?;
            headers.set("cache-control", pictures::CACHE_CONTROL)?;
            Ok(Response::from_json(&found)?.with_headers(headers))
        }
        Err(error) => no_pictures(&error),
    }
}

async fn bring_token(mut req: Request, ctx: Context) -> Result<Response> {
    let Some(pictures) = pictures(&ctx) else {
        return not_found();
    };
    let authorization = req.headers().get("authorization")?.unwrap_or_default();
    match pictures.bring(&notes(&ctx)?, &authorization, &req.bytes().await?).await {
        Ok(()) => Response::empty(),
        Err(error) => no_pictures(&error),
    }
}

/// Handles incoming fetch events.
///
/// # Errors
/// Returns a [`worker::Error`] if the request cannot be processed.
#[event(fetch)]
pub async fn main(req: Request, env: Env, _ctx: worker::Context) -> Result<Response> {
    Router::new()
        .get_async("/api/library/offers", offers)
        .get_async("/api/library/browse", browse)
        .get_async("/api/library/more", more)
        .get_async("/api/library/ready-made", ready_made)
        .get_async("/api/library/quiz/:id", quiz)
        .get_async("/api/library/quiz/:id/questions", questions)
        .get_async("/api/library/image/:id/:file", image)
        .get_async("/api/library/thumbnail/:id", thumbnail)
        .get_async("/api/pictures", search_pictures)
        .post_async("/api/pictures/token", bring_token)
        .run(req, env)
        .await
}
