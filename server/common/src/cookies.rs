use cookie::{Cookie, SameSite, time::Duration};
use http::{HeaderMap, HeaderValue, header};

/// The value of a cookie that came with a request. The first of a name counts.
pub(crate) fn read(headers: &HeaderMap, name: &str) -> Option<String> {
    let all = headers.get_all(header::COOKIE).into_iter();
    all.filter_map(|line| line.to_str().ok())
        .flat_map(Cookie::split_parse_encoded)
        .filter_map(Result::ok)
        .find(|cookie| cookie.name() == name)
        .map(|cookie| cookie.value().to_owned())
}

/// Only for the server, and not for scripts on a page.
pub(crate) fn set(headers: &mut HeaderMap, name: &str, value: String, lasts: Duration, same_site: SameSite) {
    let cookie = Cookie::build((name, value))
        .path("/")
        .http_only(true)
        .secure(true)
        .same_site(same_site)
        .max_age(lasts);
    if let Ok(value) = HeaderValue::from_str(&cookie.build().encoded().to_string()) {
        headers.append(header::SET_COOKIE, value);
    }
}

pub(crate) fn forget(headers: &mut HeaderMap, name: &str) {
    set(headers, name, String::new(), Duration::ZERO, SameSite::Lax);
}
