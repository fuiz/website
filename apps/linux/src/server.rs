//! Where the games are, and what can be asked there without being in one.

use std::time::Duration;

use fuiz_client::{
    GameStatus,
    view::{Image, Media},
};
use gtk::{
    gdk, gio,
    glib::{self, translate::IntoGlib},
};
use soup::prelude::*;

/// How long to wait for an answer.
const PATIENCE: Duration = Duration::from_secs(10);

/// The server of a Fuiz, by its website's address.
#[derive(Clone)]
pub struct Server {
    address: String,
    requests: soup::Session,
}

impl Server {
    /// The one at fuiz.org, or the one in `FUIZ_ADDRESS`.
    pub fn new() -> Self {
        let address = std::env::var("FUIZ_ADDRESS").unwrap_or_else(|_| "https://fuiz.org".into());
        Self {
            address: address.trim_end_matches('/').into(),
            requests: soup::Session::builder().user_agent("Fuiz for Linux").build(),
        }
    }

    /// Whether there is a game with this code.
    pub async fn status(&self, code: &str) -> GameStatus {
        let code = glib::Uri::escape_string(code, None, false);
        match glib::future_with_timeout(PATIENCE, self.get(&format!("/api/game/alive/{code}"))).await {
            Ok(Some((_, body))) if *body == *b"true" => GameStatus::On,
            // A server that is restarting or overloaded says nothing about the game. A code it can't
            // make sense of is no game either.
            Ok(Some((status, _))) if status < 500 && status != 429 => GameStatus::Over,
            _ => GameStatus::Unreachable,
        }
    }

    /// A picture of the game.
    pub async fn picture(&self, media: &Media) -> Option<gdk::Texture> {
        let Media::Image(Image::Corkboard { id, .. }) = media else {
            return None;
        };
        let (_, body) = self
            .get(&format!("/api/images/get/{id}"))
            .await
            .filter(|(status, _)| *status == 200)?;
        gdk::Texture::from_bytes(&body).ok()
    }

    /// Opens a connection to a game.
    pub async fn watch(&self, code: &str, id: Option<&str>) -> Option<soup::WebsocketConnection> {
        let address = self.address.replacen("http", "ws", 1);
        let message = soup::Message::new(
            "GET",
            &format!("{address}/api/game/watch/{code}/{}", id.unwrap_or("none")),
        )
        .ok()?;
        let connection = self
            .requests
            .websocket_connect_async_future(&message, None, &[], glib::Priority::DEFAULT)
            .await
            .ok()?;
        // The summary of a long quiz is larger than what is let through otherwise
        connection.set_max_incoming_payload_size(0);
        Some(connection)
    }

    async fn get(&self, path: &str) -> Option<(u32, glib::Bytes)> {
        let message = soup::Message::new("GET", &format!("{}{path}", self.address)).ok()?;
        let body = self
            .requests
            .send_and_read_future(&message, glib::Priority::DEFAULT)
            .await
            .ok()?;
        Some((message.status().into_glib().unsigned_abs(), body))
    }
}

/// Tells of the network coming and going, for as long as what it returns is kept.
pub fn on_network_change(tell: impl Fn(bool) + 'static) -> NetworkWatch {
    let monitor = gio::NetworkMonitor::default();
    let handler = monitor.connect_network_changed(move |_, available| tell(available));
    NetworkWatch(monitor, Some(handler))
}

/// See [`on_network_change`].
pub struct NetworkWatch(gio::NetworkMonitor, Option<glib::SignalHandlerId>);

impl Drop for NetworkWatch {
    fn drop(&mut self) {
        if let Some(handler) = self.1.take() {
            self.0.disconnect(handler);
        }
    }
}
