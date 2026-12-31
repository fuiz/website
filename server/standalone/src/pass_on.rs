//! Passes requests on to the parts of this that know nothing of Actix, such as the library.
//! Actix has older kinds of requests and answers of its own.

use actix_web::{
    HttpRequest, HttpResponse,
    error::{ErrorBadRequest, ErrorInternalServerError},
    http::StatusCode,
    web::Bytes,
};
use server_common::{Answer, Body, Request};

/// A request as the others know it.
pub fn request(request: &HttpRequest, body: Bytes) -> actix_web::Result<Request> {
    let mut passed_on = http::Request::builder()
        .method(request.method().as_str())
        .uri(request.uri().to_string());
    for (name, value) in request.headers() {
        passed_on = passed_on.header(name.as_str(), value.as_bytes());
    }
    passed_on.body(body).map_err(ErrorBadRequest)
}

/// Their answer as Actix knows it.
pub fn answer(answer: Answer) -> actix_web::Result<HttpResponse> {
    let (about, body) = answer.into_parts();
    let status = StatusCode::from_u16(about.status.as_u16()).map_err(ErrorInternalServerError)?;
    let mut answer = HttpResponse::build(status);
    for (name, value) in &about.headers {
        answer.append_header((name.as_str(), value.as_bytes()));
    }
    Ok(match body {
        Body::Whole(bytes) => answer.body(bytes),
        Body::Stream(stream) => answer.streaming(stream),
    })
}
