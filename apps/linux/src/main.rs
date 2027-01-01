//! Fuiz for Linux: joins live quizzes.
//!
//! What the messages of a game mean is in `fuiz-client`, which the website uses too. This connects
//! to the server and draws the screens.

mod game;
mod join;
mod look;
mod play;
mod screens;
mod server;
mod words;

use adw::prelude::*;
use gtk::{gio, glib};

/// How Linux knows this app.
const APP_ID: &str = "org.fuiz.Fuiz";

fn main() -> glib::ExitCode {
    gio::resources_register_include!("fuiz.gresource").expect("the app was built with its resources");
    // The style and the icons are found by this path.
    let app = adw::Application::builder()
        .application_id(APP_ID)
        .resource_base_path("/org/fuiz/Fuiz")
        .build();
    app.connect_startup(|_| look::apply());
    app.connect_activate(open_window);
    app.run()
}

fn open_window(app: &adw::Application) {
    if let Some(window) = app.active_window() {
        window.present();
        return;
    }
    let pages = adw::NavigationView::new();
    pages.add(&join::page(&pages));
    adw::ApplicationWindow::builder()
        .application(app)
        .title("Fuiz")
        .default_width(900)
        .default_height(680)
        .width_request(360)
        .height_request(400)
        .content(&pages)
        .build()
        .present();
}
