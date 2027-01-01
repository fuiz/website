//! Backs up to Google Drive and OneDrive, if those know this.

use ::backup::{Backup, PLACES};
use actix_web::{
    HttpRequest, HttpResponse,
    web::{self, Bytes, Data, PayloadConfig, ServiceConfig},
};
use server_common::login::Credentials;

use crate::pass_on;

/// The largest thing that is backed up, which is a picture written as text.
const MAX_SIZE: usize = 40 << 20;

pub fn from_env() -> Backup {
    let credentials = |cloud| {
        let var = |name| std::env::var(format!("AUTH_{cloud}_{name}")).unwrap_or_default();
        Credentials {
            id: var("ID"),
            secret: var("SECRET"),
            redirect_uri: var("REDIRECT_URI"),
        }
    };
    Backup::new(credentials("GOOGLE"), credentials("ONEDRIVE"))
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

async fn answer(backup: Data<Backup>, request: HttpRequest, body: Bytes) -> actix_web::Result<HttpResponse> {
    let request = pass_on::request(&request, body)?;
    pass_on::answer(backup.answer(&request).await)
}

#[cfg(test)]
mod tests {
    use actix_web::{
        App,
        test::{TestRequest, call_service, init_service, read_body},
    };

    use super::*;

    #[actix_web::test]
    async fn requests_and_answers_are_passed_on() {
        let text = str::to_owned;
        let google = Credentials {
            id: text("me"),
            secret: text("secret"),
            redirect_uri: text("https://a.org/api/gdrive/callback"),
        };
        let backup = Backup::new(google, Credentials::default());
        let app = init_service(App::new().app_data(Data::new(backup)).configure(routes)).await;

        let status = TestRequest::get().uri("/api/gdrive/status");
        let status = status
            .insert_header(("cookie", r#"google={"access_token":"a"}"#))
            .to_request();
        let status = read_body(call_service(&app, status).await).await;
        assert_eq!(status, r#"{"authenticated":true,"available":true}"#);

        let login = TestRequest::get().uri("/api/gdrive/login?return=/en").to_request();
        let login = call_service(&app, login).await;
        assert_eq!(login.status(), 302);
        assert_eq!(login.headers().get_all("set-cookie").count(), 2);

        let other = TestRequest::get().uri("/api/onedrive/status").to_request();
        let other = read_body(call_service(&app, other).await).await;
        assert_eq!(other, r#"{"authenticated":false,"available":false}"#);

        // Large enough for a picture
        let picture = TestRequest::post().uri("/api/gdrive/images/a");
        let picture = picture.set_payload(vec![b'a'; 5 << 20]).to_request();
        assert_eq!(call_service(&app, picture).await.status(), 401);
    }
}
