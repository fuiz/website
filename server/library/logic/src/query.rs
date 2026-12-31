//! Reads what someone asked of the library, as it comes in an address:
//! `?locale=de&q=vulkan&subject=Science&grade=University&community=1&lang=de,en`.

use fuiz_protocol::library::Query;
use serde::de::{DeserializeOwned, IntoDeserializer, value::Error};

/// The longest search that is looked up.
const MAX_TERM_LENGTH: usize = 200;

/// What `lang` is for every language.
const ALL_LANGUAGES: &str = "all";

/// What comes after the `?` of an address.
pub(crate) struct Params(Vec<(String, String)>);

impl Params {
    pub(crate) fn new(query: &str) -> Self {
        Self(form_urlencoded::parse(query.as_bytes()).into_owned().collect())
    }

    /// The first of that name
    pub(crate) fn get(&self, name: &str) -> Option<&str> {
        self.0
            .iter()
            .find(|(key, _)| key == name)
            .map(|(_, value)| value.as_str())
    }

    fn all<'a>(&'a self, name: &'a str) -> impl Iterator<Item = &'a str> {
        self.0
            .iter()
            .filter(move |(key, _)| key == name)
            .map(|(_, value)| value.as_str())
    }

    /// Those that are one of the values of `T`, by the names those have in JSON
    fn known<T: DeserializeOwned>(&self, name: &str) -> Vec<T> {
        self.all(name).filter_map(named).collect()
    }
}

/// The value with this name in JSON, if there is one.
pub(crate) fn named<T: DeserializeOwned>(name: &str) -> Option<T> {
    T::deserialize(IntoDeserializer::<Error>::into_deserializer(name)).ok()
}

fn base(language: &str) -> &str {
    language.split('-').next().unwrap_or(language)
}

/// The visitor's own language, or its other variants: Brazilian Portuguese finds Portuguese.
/// None where the library has nothing in it, which is the same as all of them.
pub(crate) fn languages_of(visitor: &str, available: &[String]) -> Vec<String> {
    if available.iter().any(|language| language == visitor) {
        return vec![visitor.to_owned()];
    }
    available
        .iter()
        .filter(|language| base(language) == base(visitor))
        .cloned()
        .collect()
}

/// Extra spaces make no difference to a search.
fn term(typed: &str) -> String {
    let words: Vec<_> = typed.split_whitespace().collect();
    words.join(" ").chars().take(MAX_TERM_LENGTH).collect()
}

pub(crate) fn read(params: &Params, available: &[String]) -> Query {
    let languages = match params.get("lang") {
        None => languages_of(params.get("locale").unwrap_or("en"), available),
        Some(ALL_LANGUAGES) => Vec::new(),
        Some(asked) => {
            let asked: Vec<_> = asked.split(',').collect();
            let mut languages = available.to_vec();
            languages.retain(|language| asked.contains(&language.as_str()));
            languages
        }
    };
    Query {
        term: term(params.get("q").unwrap_or_default()),
        languages,
        subjects: params.known("subject"),
        grades: params.known("grade"),
        community: params.get("community") == Some("1"),
    }
}

#[cfg(test)]
mod tests {
    use fuiz_protocol::library::{Grade, Subject};

    use super::*;

    fn read_with(query: &str, available: &[&str]) -> Query {
        let available: Vec<_> = available.iter().map(|&language| language.to_owned()).collect();
        read(&Params::new(query), &available)
    }

    fn languages(query: &str) -> Vec<String> {
        read_with(query, &["de", "en", "fr", "pt"]).languages
    }

    #[test]
    fn shows_the_visitors_language_unless_they_say_otherwise() {
        assert_eq!(languages("locale=en"), ["en"]);
        assert_eq!(languages("locale=pt-br"), ["pt"]);
        assert_eq!(languages("locale=pl"), [""; 0]);
        assert_eq!(languages("locale=en&lang=all"), [""; 0]);
        assert_eq!(languages("locale=en&lang=fr,xx,de"), ["de", "fr"]);
    }

    #[test]
    fn keeps_only_known_subjects_and_grades() {
        let query = read_with(
            "subject=Computer+Science&subject=Nope&subject=Math&grade=Primary-School&grade=9&community=1&q=rivers",
            &[],
        );
        assert_eq!(
            query,
            Query {
                term: "rivers".to_owned(),
                languages: Vec::new(),
                subjects: vec![Subject::ComputerScience, Subject::Math],
                grades: vec![Grade::PrimarySchool],
                community: true,
            }
        );
    }

    #[test]
    fn takes_no_notice_of_extra_spaces() {
        assert_eq!(read_with("q=+the++sun+", &[]).term, "the sun");
    }
}
