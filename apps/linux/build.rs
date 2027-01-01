//! Packs the style and the website's symbols into the app.

fn main() {
    // The symbols are the website's own files, so that there is one drawing of each.
    glib_build_tools::compile_resources(
        &["data", "../../website/src/lib/assets"],
        "data/resources.gresource.xml",
        "fuiz.gresource",
    );
}
