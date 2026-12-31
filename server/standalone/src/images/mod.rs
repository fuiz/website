//! Holds the pictures of games for as long as those may go on.

use actix_multipart::form::{MultipartForm, MultipartFormConfig};
use actix_web::{
    HttpResponse, Responder,
    error::ErrorNotFound,
    get,
    http::{
        StatusCode,
        header::{CacheControl, CacheDirective},
    },
    post,
    web::{self, ServiceConfig},
};
use figment::{
    Figment,
    providers::{Env, Serialized},
};
use serde::{Deserialize, Serialize};
use std::{path::PathBuf, time::Duration};
use storage::{MediaId, Memory};
use thiserror::Error;

mod storage;

/// Read from environment variables.
#[derive(Debug, Clone, Serialize, Deserialize)]
struct Config {
    /// Where uploaded images are stored.
    storage_dir: PathBuf,
    /// How many bytes of them are also kept in memory.
    cache_size: u64,
}

impl Default for Config {
    fn default() -> Self {
        Self {
            storage_dir: PathBuf::from("./corkboard-data"),
            cache_size: 256 * 1024 * 1024,
        }
    }
}

fn config_figment() -> Figment {
    Figment::new()
        .merge(Serialized::defaults(Config::default()))
        .merge(Env::prefixed("CORKBOARD_"))
}

/// How long an uploaded image is kept. The hosted server keeps it as long.
const IMAGE_EXPIRATION: Duration = Duration::from_hours(24);

/// How often to look for images that were uploaded before a restart, and are due.
const SWEEP_INTERVAL: Duration = Duration::from_hours(1);

/// The largest image taken, as it is uploaded.
const MAX_UPLOAD_MEMORY: usize = 20_000_000;

/// The images there are.
pub struct Images {
    storage: Memory,
}

impl Images {
    pub fn from_env() -> Result<Self, Box<dyn std::error::Error>> {
        let config: Config = config_figment().extract()?;
        let storage = Memory::new(&config.storage_dir, config.cache_size)?;
        Ok(Self { storage })
    }

    /// Removes what is too old, for as long as the server runs.
    pub async fn sweep(images: web::Data<Self>) {
        loop {
            let _ = images.storage.sweep(IMAGE_EXPIRATION).await;
            actix_web::rt::time::sleep(SWEEP_INTERVAL).await;
        }
    }
}

/// What this answers to, wherever it is put.
pub fn routes(config: &mut ServiceConfig) {
    config
        .app_data(MultipartFormConfig::default().memory_limit(MAX_UPLOAD_MEMORY))
        .service(get_full)
        .service(thumbnail)
        .service(upload);
}

/// Serves a stored image by its id, or 404 if it has expired or never existed.
#[get("/get/{media_id}")]
async fn get_full(data: web::Data<Images>, path: web::Path<MediaId>) -> impl Responder {
    match data.storage.retrieve(path.into_inner()).await {
        Some((bytes, content_type)) => Ok(HttpResponse::build(StatusCode::OK)
            .content_type(content_type)
            // stored bytes come from users, so browsers must not treat them as anything but an image
            .insert_header(("x-content-type-options", "nosniff"))
            // An id only ever stands for one image. A phone shows it on several screens and
            // after a reload, which without this may load it from here every time.
            .insert_header(CacheControl(vec![
                CacheDirective::Private,
                CacheDirective::MaxAge(IMAGE_EXPIRATION.as_secs() as u32),
                CacheDirective::Extension("immutable".to_owned(), None),
            ]))
            .body(bytes)),
        None => Err(ErrorNotFound("This file was not found")),
    }
}

#[derive(MultipartForm)]
struct ImageUpload {
    #[multipart(limit = "25 MiB")]
    image: actix_multipart::form::bytes::Bytes,
}

#[derive(Error, Debug)]
enum ImageDecodingError {
    #[error("type is not recognizable")]
    NotRecognizable(#[from] std::io::Error),
    #[error("{0}")]
    StorageError(#[from] corkboard::StorageError),
}

impl actix_web::error::ResponseError for ImageDecodingError {
    fn status_code(&self) -> StatusCode {
        match self {
            Self::NotRecognizable(_) => StatusCode::INTERNAL_SERVER_ERROR,
            Self::StorageError(e) => StatusCode::from_u16(e.status_code()).unwrap_or(StatusCode::INTERNAL_SERVER_ERROR),
        }
    }
}

/// Shrinks an uploaded image to a thumbnail and returns it, storing nothing.
#[post("/thumbnail")]
async fn thumbnail(image_upload: MultipartForm<ImageUpload>) -> impl Responder {
    let ImageUpload { image } = image_upload.into_inner();

    let thumbnail = corkboard::generate_thumbnail(&image.data)?;

    Ok::<HttpResponse, ImageDecodingError>(
        HttpResponse::build(StatusCode::OK)
            .content_type(thumbnail.content_type)
            .body(thumbnail.bytes),
    )
}

/// Stores an uploaded image for a day and returns the id to fetch it by.
#[post("/upload")]
async fn upload(data: web::Data<Images>, image_upload: MultipartForm<ImageUpload>) -> impl Responder {
    let ImageUpload { image } = image_upload.into_inner();

    let corkboard::StoredImage { bytes, content_type } = corkboard::prepare_for_storage(Vec::from(image.data))?;
    let content_type = content_type.parse().unwrap_or(mime::IMAGE_PNG);

    let media_id = MediaId::new();
    data.storage
        .store(media_id, actix_web::web::Bytes::from(bytes), content_type)
        .await?;

    actix_web::rt::spawn(async move {
        actix_web::rt::time::sleep(IMAGE_EXPIRATION).await;
        data.storage.delete(media_id).await;
    });

    Ok::<actix_web::web::Json<MediaId>, ImageDecodingError>(web::Json(media_id))
}

#[cfg(test)]
#[allow(clippy::result_large_err)]
mod tests {
    use super::*;
    use actix_web::App;

    #[test]
    fn config_from_env() {
        figment::Jail::expect_with(|jail| {
            jail.set_env("CORKBOARD_STORAGE_DIR", "/data");

            let config: Config = config_figment().extract()?;
            assert_eq!(config.storage_dir, PathBuf::from("/data"));
            assert_eq!(config.cache_size, 256 * 1024 * 1024);
            Ok(())
        });
    }

    #[actix_web::test]
    async fn a_picture_may_be_kept_by_the_phone_that_loaded_it() {
        let dir = std::env::temp_dir().join(format!("corkboard-test-{}", std::process::id()));
        let storage = Memory::new(&dir, 1024).unwrap();
        let id = MediaId::new();
        storage
            .store(id, web::Bytes::from_static(b"picture"), mime::IMAGE_PNG)
            .await
            .unwrap();
        let app = App::new()
            .app_data(web::Data::new(Images { storage }))
            .configure(routes);
        let app = actix_web::test::init_service(app).await;

        let hex = serde_json::to_value(id).unwrap();
        for (id, kept) in [
            (hex.as_str().unwrap(), Some("private, max-age=86400, immutable")),
            ("0000000000000000", None),
        ] {
            let request = actix_web::test::TestRequest::get()
                .uri(&format!("/get/{id}"))
                .to_request();
            let response = actix_web::test::call_service(&app, request).await;
            let header = response.headers().get("cache-control");
            assert_eq!(header.map(|value| value.to_str().unwrap()), kept);
        }
        std::fs::remove_dir_all(dir).unwrap();
    }
}
