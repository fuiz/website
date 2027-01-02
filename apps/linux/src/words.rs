//! What the app says, in the reader's language. The website says the same, so the
//! words are in `messages`, at the top of the repository.

use std::{collections::HashMap, sync::LazyLock};

use gtk::glib;
use intl_pluralrules::{PluralCategory, PluralRuleType, PluralRules};
use serde_json::Value;
use unic_langid::LanguageIdentifier;

macro_rules! languages {
    ($($name:literal),*) => {
        &[$(($name, include_str!(concat!("../../../messages/", $name, ".json")))),*]
    };
}

/// Every language there is, with what is said in it.
static LANGUAGES: &[(&str, &str)] = languages![
    "en", "ar", "az", "de", "es", "eu", "fr", "id", "it", "nl", "pl", "pt-br", "zh-cn"
];

struct Words {
    language: LanguageIdentifier,
    messages: HashMap<String, Value>,
}

static WORDS: LazyLock<Words> = LazyLock::new(|| {
    let (name, file) = glib::language_names()
        .iter()
        .find_map(|wanted| named(wanted))
        .unwrap_or(LANGUAGES[0]);
    Words {
        language: name.parse().expect("every language has a proper name"),
        messages: serde_json::from_str(file).expect("the words are checked with the website"),
    }
});

/// The language the system calls this, such as `pt_BR.UTF-8`. One from another country will do.
fn named(wanted: &str) -> Option<(&'static str, &'static str)> {
    let wanted = wanted.split(['.', '@']).next()?.replace('_', "-").to_lowercase();
    let language = |name: &str| name.split('-').next().map(str::to_owned);
    let same = LANGUAGES.iter().find(|(name, _)| *name == wanted);
    let close = || LANGUAGES.iter().find(|(name, _)| language(name) == language(&wanted));
    same.or_else(close).copied()
}

/// The words for `key`.
pub fn say(key: &str) -> String {
    say_with(key, &[])
}

/// The same, with something filled in.
pub fn say_with(key: &str, values: &[(&str, &str)]) -> String {
    let words = &*WORDS;
    let message = words
        .messages
        .get(key)
        .unwrap_or_else(|| panic!("there are no words for {key}"));
    let text = message
        .as_str()
        .or_else(|| counted(&message[0], values, &words.language))
        .unwrap_or_default();
    values.iter().fold(text.to_owned(), |text, (name, value)| {
        text.replace(&format!("{{{name}}}"), value)
    })
}

/// A number the way it is written in the reader's language, such as 1,000.
pub fn number(number: u64) -> String {
    grouped(number, WORDS.language.language.as_str())
}

/// The same for one that may be negative or have decimals, of which it gets this many.
pub fn decimal(number: f64, decimals: usize) -> String {
    written(number, decimals, WORDS.language.language.as_str())
}

fn written(number: f64, decimals: usize, language: &str) -> String {
    let digits = format!("{:.decimals$}", number.abs());
    let (whole, fraction) = digits.split_once('.').unwrap_or((&digits, ""));
    // A year stays in one piece
    let whole = match whole.parse() {
        Ok(large) if large >= 10_000 => grouped(large, language),
        _ => whole.to_owned(),
    };
    let sign = if number < 0.0 && digits.contains(|digit| ('1'..='9').contains(&digit)) {
        "-"
    } else {
        ""
    };
    let point = match language {
        "en" | "ar" | "zh" => ".",
        _ => ",",
    };
    if fraction.is_empty() {
        format!("{sign}{whole}")
    } else {
        format!("{sign}{whole}{point}{fraction}")
    }
}

fn grouped(number: u64, language: &str) -> String {
    // Some leave numbers of four digits alone
    let (separator, from) = match language {
        "en" | "ar" | "zh" => (",", 1_000),
        "fr" => ("\u{202f}", 1_000),
        "pl" => ("\u{a0}", 10_000),
        "es" => (".", 10_000),
        _ => (".", 1_000),
    };
    let digits = number.to_string();
    if number < from {
        return digits;
    }
    let groups = digits.as_bytes().rchunks(3).rev();
    groups.map(String::from_utf8_lossy).collect::<Vec<_>>().join(separator)
}

/// The form of a message that goes with the numbers in it, as in "1 point" and "2 points".
fn counted<'a>(message: &'a Value, values: &[(&str, &str)], language: &LanguageIdentifier) -> Option<&'a str> {
    // Such as "local countPlural = count: plural", for what the forms are told apart by
    let sorts: Vec<(&str, &str)> = message["declarations"]
        .as_array()?
        .iter()
        .filter_map(|line| {
            let (name, rule) = line.as_str()?.strip_prefix("local ")?.split_once(" = ")?;
            let (value, rule) = rule.split_once(": ")?;
            let value = values.iter().find(|(name, _)| *name == value)?.1;
            let kind = if rule.contains("ordinal") {
                PluralRuleType::ORDINAL
            } else {
                PluralRuleType::CARDINAL
            };
            let sort = PluralRules::create(language.clone(), kind).ok()?.select(value).ok()?;
            Some((name, category(&sort)))
        })
        .collect();
    let fits = |form: &str| {
        form.split(", ").all(|part| {
            part.split_once('=')
                .is_some_and(|(name, wanted)| wanted == "*" || sorts.contains(&(name, wanted)))
        })
    };
    // The one for anything else is last in the files, but not once they have been read
    let forms = message["match"].as_object()?;
    let fitting = forms.iter().filter(|(form, _)| fits(form));
    fitting.min_by_key(|(form, _)| form.matches('*').count())?.1.as_str()
}

fn category(sort: &PluralCategory) -> &'static str {
    match sort {
        PluralCategory::ZERO => "zero",
        PluralCategory::ONE => "one",
        PluralCategory::TWO => "two",
        PluralCategory::FEW => "few",
        PluralCategory::MANY => "many",
        PluralCategory::OTHER => "other",
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_the_language_the_system_asks_for() {
        let found = |wanted| named(wanted).map(|(name, _)| name);
        assert_eq!(found("pt_BR.UTF-8"), Some("pt-br"));
        assert_eq!(found("pt_PT"), Some("pt-br"));
        assert_eq!(found("de_AT"), Some("de"));
        assert_eq!(found("C"), None);
    }

    #[test]
    fn knows_every_language() {
        let folder = concat!(env!("CARGO_MANIFEST_DIR"), "/../../messages");
        let mut files: Vec<_> = std::fs::read_dir(folder)
            .unwrap()
            .map(|file| file.unwrap().path().file_stem().unwrap().to_str().unwrap().to_owned())
            .collect();
        let mut known: Vec<_> = LANGUAGES.iter().map(|(name, _)| *name).collect();
        files.sort();
        known.sort_unstable();
        assert_eq!(files, known);
    }

    #[test]
    fn counts() {
        let count = |language: &str, key: &str, count| {
            let words: Value = serde_json::from_str(named(language).unwrap().1).unwrap();
            let message = &words[key][0];
            counted(message, &[("count", count)], &language.parse().unwrap())
                .unwrap()
                .to_owned()
        };
        assert_eq!(count("en", "points_earned", "1"), "{shown} pt");
        assert_eq!(count("en", "points_earned", "5"), "{shown} pts");
        assert_ne!(
            count("pl", "word_cloud_preview", "1"),
            count("pl", "word_cloud_preview", "5")
        );
    }

    #[test]
    fn groups_digits() {
        assert_eq!(grouped(1_234_567, "en"), "1,234,567");
        assert_eq!(grouped(999, "en"), "999");
        assert_eq!(grouped(1000, "de"), "1.000");
        assert_eq!(grouped(1000, "es"), "1000");
    }

    #[test]
    fn writes_decimals() {
        assert_eq!(written(-12_345.5, 2, "en"), "-12,345.50");
        assert_eq!(written(3.4, 1, "de"), "3,4");
        assert_eq!(written(1999.0, 0, "de"), "1999");
        assert_eq!(written(-0.04, 1, "en"), "0.0");
    }

    /// A word that isn't there would only be missed on the screen that says it.
    #[test]
    fn every_word_is_there() {
        let sources = [
            include_str!("join.rs"),
            include_str!("play.rs"),
            include_str!("screens.rs"),
            include_str!("screens/multiple_choice.rs"),
            include_str!("screens/order.rs"),
            include_str!("screens/parts.rs"),
            include_str!("screens/pin.rs"),
            include_str!("screens/scale.rs"),
            include_str!("screens/slider.rs"),
            include_str!("screens/teams.rs"),
            include_str!("screens/votes.rs"),
            include_str!("screens/written.rs"),
        ];
        let words: HashMap<String, Value> = serde_json::from_str(LANGUAGES[0].1).unwrap();
        for key in sources
            .iter()
            .flat_map(|source| source.split("say(\"").chain(source.split("say_with(\"")).skip(1))
        {
            let key = key.split('"').next().unwrap();
            assert!(
                !key.chars().all(|c| c.is_ascii_lowercase() || c == '_') || words.contains_key(key),
                "{key}"
            );
        }
    }
}
