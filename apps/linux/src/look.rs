//! The colours and symbols of Fuiz, the same as on the website. They are in `design/look.json`, at
//! the top of the repository.

use std::{fmt::Write, sync::LazyLock};

use gtk::gdk;
use serde::Deserialize;

/// What is in the file.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Look {
    brand: String,
    correct: String,
    incorrect: String,
    /// Gold, silver and bronze.
    medals: [String; 3],
    /// A colour for each answer. After the last one they start over.
    pub answers: Vec<AnswerColour>,
    symbol_sets: Vec<SymbolSet>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AnswerColour {
    face: String,
    edge: String,
    /// The edge in a dark window.
    edge_dark: String,
}

/// Symbols the host can choose for the answers, in the order of the colours.
#[derive(Deserialize)]
struct SymbolSet {
    name: String,
    symbols: Vec<String>,
}

pub static LOOK: LazyLock<Look> =
    LazyLock::new(|| serde_json::from_str(include_str!("../../../design/look.json")).expect("it is as described here"));

impl Look {
    /// The symbol of the answer at this place, from the set the host chose. A set this version
    /// doesn't know gives the first one.
    pub fn symbol(&self, set: Option<&str>, place: usize) -> &str {
        let chosen = self.symbol_sets.iter().find(|known| Some(known.name.as_str()) == set);
        let symbols = &chosen.unwrap_or(&self.symbol_sets[0]).symbols;
        &symbols[place % symbols.len()]
    }

    /// The colours, for `data/style.css` and the widgets to use by name.
    fn style(&self) -> String {
        let Self {
            brand,
            correct,
            incorrect,
            medals: [gold, silver, bronze],
            ..
        } = self;
        let mut light = format!(
            ":root {{ --brand: {brand}; --correct: {correct}; --incorrect: {incorrect}; }}\n\
             .gold {{ color: {gold}; }}\n.silver {{ color: {silver}; }}\n.bronze {{ color: {bronze}; }}\n"
        );
        let mut dark = String::new();
        for (place, AnswerColour { face, edge, edge_dark }) in self.answers.iter().enumerate() {
            let _ = writeln!(light, ".palette-{place} {{ --face: {face}; --edge: {edge}; }}");
            let _ = writeln!(dark, ".palette-{place} {{ --edge: {edge_dark}; }}");
        }
        format!("{light}@media (prefers-color-scheme: dark) {{\n{dark}}}\n")
    }
}

/// Makes the colours known to the app's windows.
pub fn apply() {
    let style = gtk::CssProvider::new();
    style.load_from_string(&LOOK.style());
    gtk::style_context_add_provider_for_display(
        &gdk::Display::default().expect("there is a screen to draw on"),
        &style,
        gtk::STYLE_PROVIDER_PRIORITY_APPLICATION,
    );
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A symbol left out there would only be missed by those who play with it.
    #[test]
    fn every_symbol_is_packed() {
        let packed = include_str!("../data/resources.gresource.xml");
        for symbol in LOOK.symbol_sets.iter().flat_map(|set| &set.symbols) {
            assert!(packed.contains(&format!("fuiz-{symbol}-symbolic.svg")), "{symbol}");
        }
    }

    #[test]
    fn starts_over_after_the_last_symbol() {
        assert_eq!(LOOK.symbol(Some("chess"), 9), LOOK.symbol(Some("chess"), 1));
        assert_eq!(LOOK.symbol(Some("not there yet"), 0), LOOK.symbol(Some("garden"), 0));
    }
}
