//! Lets someone in with their account at another site, by OAuth. All that comes of it is a cookie.

use std::time::Duration;

pub use cookie::SameSite;
use cookie::time::Duration as Lasts;
use http::{HeaderMap, HeaderValue, StatusCode, header};
use reqwest::Client;
use serde::{Deserialize, Serialize};
use thiserror::Error;
use url::Url;

use crate::{Answer, Params, Request, cookies, empty, random};

/// How long the other site has to answer.
const PATIENCE: Duration = Duration::from_secs(20);

/// How much of a login goes in one cookie. Browsers take 4096 bytes, with its name and with what
/// gets longer on the way, such as a quote.
const COOKIE_LENGTH: usize = 3500;

/// What lets this into someone's account.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Login {
    /// Good for an hour or two
    pub access_token: String,
    /// Gets another one of those
    pub refresh_token: Option<String>,
}

/// Why someone couldn't log in.
#[derive(Debug, Error)]
pub enum Error {
    /// The other site didn't want to, or was asked for something odd
    #[error("{0}")]
    BadRequest(&'static str),
    /// It isn't they who asked to log in
    #[error("{0}")]
    NotAllowed(&'static str),
    /// The other site doesn't answer, or not to this
    #[error("the login couldn't be checked: {0}")]
    Unreachable(#[from] reqwest::Error),
}

impl Error {
    /// What that is in HTTP.
    pub fn status(&self) -> StatusCode {
        match self {
            Self::BadRequest(_) => StatusCode::BAD_REQUEST,
            Self::NotAllowed(_) => StatusCode::FORBIDDEN,
            Self::Unreachable(_) => StatusCode::BAD_GATEWAY,
        }
    }
}

/// What the other site knows this one by.
#[derive(Debug, Clone, Default)]
pub struct Credentials {
    /// Says which site is asking. Anyone who logs in sees it
    pub id: String,
    /// Proves that it is
    pub secret: String,
    /// Where people are sent back to
    pub redirect_uri: String,
}

impl Credentials {
    /// Whether there is all that it takes to log someone in.
    pub fn are_complete(&self) -> bool {
        ![&self.id, &self.secret, &self.redirect_uri]
            .into_iter()
            .any(String::is_empty)
    }
}

/// A site where people have accounts.
#[derive(Debug, Clone)]
pub struct Provider {
    /// What it knows this site by
    pub credentials: Credentials,
    /// Where people log in
    pub authorize: String,
    /// Where logins are given out
    pub tokens: String,
    /// What this may do there, and other things to ask for
    pub ask_for: &'static [(&'static str, &'static str)],
    /// The cookies with the [`Login`]: as many as it may need, as browsers keep only short ones
    pub cookies: &'static [&'static str],
    /// Whether it comes along when they arrive from another site. It has to where the page they
    /// come back to asks who they are: they arrive there from logging in
    pub same_site: SameSite,
    /// The cookie with something only their browser knows, to see that it is they who come back
    pub state_cookie: &'static str,
    /// The cookie with the page they were on
    pub page_cookie: &'static str,
    /// What to ask with
    pub http: Client,
}

impl Provider {
    /// The login that came with a request, if any.
    pub fn login(&self, headers: &HeaderMap) -> Option<Login> {
        let parts = self.cookies.iter().filter_map(|cookie| cookies::read(headers, cookie));
        serde_json::from_str(&parts.collect::<String>()).ok()
    }

    /// Writes a login down in their browser, for a year.
    pub fn remember(&self, login: &Login, headers: &mut HeaderMap) {
        let Ok(text) = serde_json::to_string(login) else { return };
        let mut rest = text.as_str();
        for cookie in self.cookies {
            let (part, after) = rest.split_at(rest.floor_char_boundary(COOKIE_LENGTH));
            rest = after;
            if part.is_empty() {
                // A longer one may have left something in it
                cookies::forget(headers, cookie);
            } else {
                cookies::set(headers, cookie, part.to_owned(), Lasts::days(365), self.same_site);
            }
        }
        if !rest.is_empty() {
            log::error!("a login of {} bytes is too long for its cookies", text.len());
        }
    }

    /// Sends them off to log in, to come back to the page in `?return=`.
    pub fn start(&self, request: &Request) -> Answer {
        let state = format!("{:032x}", u128::from_ne_bytes(random()));
        let query = form_urlencoded::Serializer::new(String::new())
            .append_pair("client_id", &self.credentials.id)
            .append_pair("redirect_uri", &self.credentials.redirect_uri)
            .append_pair("response_type", "code")
            .extend_pairs(self.ask_for)
            .append_pair("state", &state)
            .finish();
        let mut answer = redirect(&format!("{}?{query}", self.authorize));
        let headers = answer.headers_mut();
        let page = page_to_return_to(request);
        cookies::set(headers, self.state_cookie, state, Lasts::minutes(10), SameSite::Lax);
        cookies::set(headers, self.page_cookie, page, Lasts::minutes(10), SameSite::Lax);
        answer
    }

    /// They come back, with a code to get a [`Login`] for. If they chose not to log in after all,
    /// they go to what `declined` says for the page they were on.
    ///
    /// # Errors
    ///
    /// When it isn't they who come back, or the other site doesn't take the code.
    pub async fn finish(&self, request: &Request, declined: impl Fn(String) -> String) -> Result<Answer, Error> {
        let headers = request.headers();
        let asked = Params::new(request.uri().query().unwrap_or_default());
        let page = own_page(cookies::read(headers, self.page_cookie).as_deref());

        let (page, login) = match asked.get("error") {
            Some("access_denied") => (declined(page), None),
            Some(_) => return Err(Error::BadRequest("the login was refused")),
            None => {
                let code = asked.get("code").ok_or(Error::BadRequest("there is no code"))?;
                let state = cookies::read(headers, self.state_cookie);
                let state = state.ok_or(Error::NotAllowed("this took too long, try again"))?;
                if asked.get("state") != Some(&state) {
                    return Err(Error::NotAllowed("someone else asked for this"));
                }
                (page, Some(self.exchange(code).await?))
            }
        };

        let mut answer = redirect(&page);
        let headers = answer.headers_mut();
        cookies::forget(headers, self.state_cookie);
        cookies::forget(headers, self.page_cookie);
        if let Some(login) = login {
            self.remember(&login, headers);
        }
        Ok(answer)
    }

    /// Logs them out, and sends them to the page in `?return=`.
    pub fn end(&self, request: &Request) -> Answer {
        let mut answer = redirect(&page_to_return_to(request));
        for cookie in self.cookies {
            cookies::forget(answer.headers_mut(), cookie);
        }
        answer
    }

    async fn ask(&self, given: &[(&str, &str)]) -> reqwest::Result<reqwest::Response> {
        let Credentials { id, secret, .. } = &self.credentials;
        let form = [&[("client_id", &**id), ("client_secret", secret)], given].concat();
        let request = self.http.post(&self.tokens).form(&form);
        let request = request.header(header::ACCEPT, "application/json");
        request.timeout(PATIENCE).send().await
    }

    /// The login that a code stands for.
    async fn exchange(&self, code: &str) -> reqwest::Result<Login> {
        let given = [
            ("grant_type", "authorization_code"),
            ("code", code),
            ("redirect_uri", &self.credentials.redirect_uri),
        ];
        self.ask(&given).await?.error_for_status()?.json().await
    }

    /// A new login for one that is too old, or nothing when it is no good anymore.
    ///
    /// # Errors
    ///
    /// When the other site can't be asked. Logging in again wouldn't help with that.
    pub async fn refresh(&self, login: &Login) -> reqwest::Result<Option<Login>> {
        let Some(refresh_token) = &login.refresh_token else {
            return Ok(None);
        };
        let given = [("grant_type", "refresh_token"), ("refresh_token", refresh_token)];
        let response = self.ask(&given).await?;
        let status = response.status();
        if status.is_client_error() && status != StatusCode::TOO_MANY_REQUESTS {
            return Ok(None);
        }
        let given: Login = response.error_for_status()?.json().await?;
        Ok(Some(Login {
            refresh_token: given.refresh_token.or_else(|| login.refresh_token.clone()),
            ..given
        }))
    }
}

fn redirect(to: &str) -> Answer {
    let mut answer = empty(StatusCode::FOUND);
    if let Ok(to) = HeaderValue::from_str(to) {
        answer.headers_mut().insert(header::LOCATION, to);
    }
    answer
}

fn page_to_return_to(request: &Request) -> String {
    let asked = Params::new(request.uri().query().unwrap_or_default());
    own_page(asked.get("return"))
}

/// Where to go afterwards: only a page of this site, never another one's.
fn own_page(requested: Option<&str>) -> String {
    const HOME: &str = "/";
    let site = Url::parse("http://fuiz.invalid").expect("it is right here");
    let requested = requested.filter(|requested| !requested.is_empty());
    let page = requested.and_then(|requested| site.join(requested).ok());
    let Some(page) = page.filter(|page| page.origin() == site.origin()) else {
        return HOME.to_owned();
    };
    // Two slashes at the start, as `/.//` leaves behind, would name another site again
    let path = page.path().trim_start_matches('/');
    let query = page.query().map(|query| format!("?{query}"));
    format!("/{path}{}", query.unwrap_or_default())
}

#[cfg(test)]
mod tests {
    use serde_json::json;
    use wiremock::{
        Mock, MockServer, ResponseTemplate,
        matchers::{body_string_contains, method},
    };

    use super::*;

    async fn provider() -> (MockServer, Provider) {
        let server = MockServer::start().await;
        let text = str::to_owned;
        let provider = Provider {
            credentials: Credentials {
                id: text("me"),
                secret: text("secret"),
                redirect_uri: text("https://fuiz.org/back"),
            },
            authorize: text("https://other.example/login"),
            tokens: server.uri(),
            ask_for: &[("scope", "all of it")],
            cookies: &["login", "login_2"],
            same_site: SameSite::Strict,
            state_cookie: "state",
            page_cookie: "page",
            http: Client::new(),
        };
        (server, provider)
    }

    fn request(path: &str, cookies: &str) -> Request {
        let request = http::Request::builder().uri(path).header("cookie", cookies);
        request.body(bytes::Bytes::new()).unwrap()
    }

    fn location(answer: &Answer) -> &str {
        assert_eq!(answer.status(), 302);
        answer.headers()["location"].to_str().unwrap()
    }

    fn cookies(answer: &Answer) -> Vec<&str> {
        let all = answer.headers().get_all("set-cookie").iter();
        all.map(|cookie| cookie.to_str().unwrap()).collect()
    }

    /// What a browser sends of these from then on.
    fn kept(cookies: &[&str]) -> String {
        let kept: Vec<_> = cookies.iter().map(|cookie| cookie.split(';').next().unwrap()).collect();
        kept.join("; ")
    }

    #[tokio::test]
    async fn someone_logs_in_and_out() {
        let (server, provider) = provider().await;
        let login = json!({"access_token": "a\"b", "refresh_token": "r", "expires_in": 3599});
        Mock::given(method("POST"))
            .and(body_string_contains(
                "client_id=me&client_secret=secret&grant_type=authorization_code&code=c%2F1\
                &redirect_uri=https%3A%2F%2Ffuiz.org%2Fback",
            ))
            .respond_with(ResponseTemplate::new(200).set_body_json(login))
            .mount(&server)
            .await;

        let start = provider.start(&request("/login?return=%2Fde%2Fcreate%3Fa%3D1", ""));
        let other = Url::parse(location(&start)).unwrap();
        assert!(location(&start).starts_with(
            "https://other.example/login?client_id=me&redirect_uri=https%3A%2F%2Ffuiz.org%2Fback\
            &response_type=code&scope=all+of+it&state="
        ));
        let state = other.query_pairs().last().unwrap().1.into_owned();
        assert_eq!(state.len(), 32);
        let set = cookies(&start);
        let attributes = "; HttpOnly; SameSite=Lax; Secure; Path=/; Max-Age=600";
        assert!(set.iter().all(|cookie| cookie.ends_with(attributes)), "{set:?}");
        let kept = kept(&set);

        let back = async |query: &str, cookies: &str| {
            let request = request(&format!("/back?{query}"), cookies);
            let answer = provider.finish(&request, |page| format!("/declined{page}")).await;
            answer.map_err(|error| error.status().as_u16())
        };
        let status = async |query: &str, cookies: &str| back(query, cookies).await.unwrap_err();
        assert_eq!(status(&format!("code=c%2F1&state={state}"), "").await, 403);
        assert_eq!(status("code=c%2F1&state=guess", &kept).await, 403);
        assert_eq!(status("code=c%2F1", &kept).await, 403);
        assert_eq!(status(&format!("state={state}"), &kept).await, 400);
        assert_eq!(status("error=server_error", &kept).await, 400);
        assert_eq!(status(&format!("code=wrong&state={state}"), &kept).await, 502);

        let declined = back("error=access_denied", &kept).await.unwrap();
        assert_eq!(location(&declined), "/declined/de/create?a=1");
        assert!(cookies(&declined).iter().all(|cookie| cookie.contains("Max-Age=0")));

        let done = back(&format!("code=c%2F1&state={state}"), &kept).await.unwrap();
        assert_eq!(location(&done), "/de/create?a=1");
        let cookie = cookies(&done)[2];
        assert!(cookie.ends_with("; HttpOnly; SameSite=Strict; Secure; Path=/; Max-Age=31536000"));
        let login = provider.login(request("/", cookie.split(';').next().unwrap()).headers());
        assert_eq!(login.unwrap().access_token, "a\"b");

        let end = provider.end(&request("/logout?return=//evil.example", ""));
        assert_eq!(location(&end), "/");
        assert!(cookies(&end)[0].starts_with("login=; ") && cookies(&end)[0].contains("Max-Age=0"));
    }

    #[tokio::test]
    async fn a_login_that_is_too_long_for_one_cookie_takes_more() {
        let (_server, provider) = provider().await;
        let login = |length| Login {
            access_token: "a".repeat(length),
            refresh_token: None,
        };
        let remember = |login| {
            let mut answer = empty(StatusCode::OK);
            provider.remember(&login, answer.headers_mut());
            cookies(&answer).into_iter().map(str::to_owned).collect::<Vec<_>>()
        };
        let long = remember(login(5000));
        assert!(long.iter().all(|cookie| cookie.len() < 4096));
        let sent = kept(&long.iter().map(String::as_str).collect::<Vec<_>>());
        assert_eq!(provider.login(request("/", &sent).headers()), Some(login(5000)));
        // Nothing is left of it after a shorter one
        let short = remember(login(50));
        assert!(short[1].starts_with("login_2=; ") && short[1].contains("Max-Age=0"));
        let sent = kept(&short.iter().map(String::as_str).collect::<Vec<_>>());
        assert_eq!(provider.login(request("/", &sent).headers()), Some(login(50)));
    }

    #[tokio::test]
    async fn being_logged_out_is_told_apart_from_no_answer() {
        let login = Login {
            access_token: "old".to_owned(),
            refresh_token: Some("r".to_owned()),
        };
        let refreshed = async |status| {
            let (server, provider) = provider().await;
            let answer = ResponseTemplate::new(status).set_body_json(json!({"access_token": "new"}));
            Mock::given(body_string_contains("grant_type=refresh_token&refresh_token=r"))
                .respond_with(answer)
                .mount(&server)
                .await;
            provider.refresh(&login).await
        };
        let new = Login {
            access_token: "new".to_owned(),
            ..login.clone()
        };
        assert_eq!(refreshed(200).await.unwrap(), Some(new));
        assert_eq!(refreshed(400).await.unwrap(), None);
        assert!(refreshed(429).await.is_err());
        assert!(refreshed(503).await.is_err());
    }

    #[test]
    fn keeps_pages_of_this_site_and_turns_away_the_rest() {
        assert_eq!(own_page(Some("/de/create?a=1#b")), "/de/create?a=1");
        for other in [
            "https://evil.example/x",
            "//evil.example",
            "/\\evil.example",
            "/\t/evil.example",
            "javascript:alert(1)",
            "",
        ] {
            assert_eq!(own_page(Some(other)), "/", "{other}");
        }
        assert_eq!(own_page(None), "/");
        // Starts with `/`, but is tidied up to `//evil.example`
        assert_eq!(own_page(Some("/.//evil.example")), "/evil.example");
    }
}
