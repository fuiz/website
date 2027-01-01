//! Packs the style, the symbols and the icons into the app.

fn main() {
    // The website has the same ones.
    glib_build_tools::compile_resources(
        &["data", "../../design"],
        "data/resources.gresource.xml",
        "fuiz.gresource",
    );
}
