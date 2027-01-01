//! Someone's account at a cloud, and how to ask for something there.

use std::time::Duration;

use reqwest::{Method, RequestBuilder, Response, StatusCode};
use server_common::login::{Login, Provider};

use crate::Error;

/// How long it has to answer, with a large picture on the way.
pub(crate) const PATIENCE: Duration = Duration::from_secs(120);

/// A cloud, and what it knows this site by.
#[derive(Debug, Clone)]
pub(crate) struct Cloud {
    pub accounts: Provider,
    /// Has the files
    pub api: String,
}

/// Someone who has logged in to it.
pub(crate) struct Account<'a> {
    pub cloud: &'a Cloud,
    pub login: &'a mut Login,
}

impl Account<'_> {
    /// Asks for something at a full address, with a new login if this one is too old.
    pub(crate) async fn ask(
        &mut self,
        method: Method,
        address: &str,
        more: impl Fn(RequestBuilder) -> RequestBuilder,
    ) -> Result<Response, Error> {
        let accounts = &self.cloud.accounts;
        let send = |token: &str| {
            let request = accounts.http.request(method.clone(), address);
            more(request).bearer_auth(token).timeout(PATIENCE).send()
        };
        let mut response = send(&self.login.access_token).await?;
        if response.status() == StatusCode::UNAUTHORIZED {
            let refreshed = accounts.refresh(self.login).await?;
            *self.login = refreshed.ok_or(Error::LoggedOut)?;
            response = send(&self.login.access_token).await?;
        }
        answer(response)
    }
}

/// What came of it.
pub(crate) fn answer(response: Response) -> Result<Response, Error> {
    match response.status() {
        StatusCode::UNAUTHORIZED => Err(Error::LoggedOut),
        StatusCode::NOT_FOUND => Err(Error::NotFound),
        StatusCode::CONFLICT => Err(Error::AlreadyThere),
        StatusCode::PRECONDITION_FAILED => Err(Error::Changed),
        _ => Ok(response.error_for_status()?),
    }
}
