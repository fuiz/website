//! A few quizzes for someone who hasn't asked for any.

use std::collections::HashSet;

use fuiz_protocol::library::Quiz;
use futures_util::future::{try_join, try_join_all};

use crate::{
    Database,
    query::{Params, languages_of},
    quiz::{languages, quiz},
    search::{Filters, search},
};

/// So many of them.
const SHOWN: usize = 3;

/// Enough to find that many with a picture, each on another subject.
const LOOKED_THROUGH: u32 = 24;

/// Picked by hand for each language: every question has a picture, the cover is good to look at,
/// and each is on another subject.
const PICKS: [(&str, [&str; SHOWN]); 8] = [
    (
        "de",
        [
            // Säugetiere erkennen
            "03cee9ed-129d-504d-8b33-947b81df15ce",
            // Berühmte Brücken der Welt
            "2660311a-77bf-5214-bc0a-dfe093bc4eb2",
            // Berühmte Gemälde: Barock
            "7dbf9dfc-ca1d-5d75-a90f-983d3832c439",
        ],
    ),
    (
        "en",
        [
            // Name That Mammal
            "048f1820-6ea8-50ca-b5c6-e776898508f2",
            // Famous Bridges of the World
            "e765fadc-1ee2-5645-9cd7-02dc583b88df",
            // Famous Paintings: Baroque
            "f17779bf-2b44-5cc5-9a93-d6b64c9ac569",
        ],
    ),
    (
        "es",
        [
            // Reconoce las aves
            "5179ad67-55bb-549d-835e-22f78c8aa9e7",
            // Puentes famosos del mundo
            "4de7ce51-f825-5a8e-8a09-14fd4a2bfeb7",
            // Cuadros famosos: Barroco
            "94585d83-878d-5306-b7a5-536a7331a7b7",
        ],
    ),
    (
        "fr",
        [
            // Reconnaître les mammifères
            "79983840-518d-5af5-a9fa-e105882c08f1",
            // Ponts célèbres du monde
            "8daff923-0a83-530e-b03d-a37175951a90",
            // Tableaux célèbres : Baroque
            "56061ce8-13cb-5516-9be0-5465c46a5de3",
        ],
    ),
    (
        "it",
        [
            // Riconosci i mammiferi
            "452b616c-fad8-57d0-9416-1109e2f2e8c5",
            // Ponti famosi del mondo
            "5a3e2b9d-c14a-5136-bed9-4c57c8d2e766",
            // Dipinti famosi: Barocco
            "6a77fb06-7610-58b5-a273-10e46a413808",
        ],
    ),
    (
        "nl",
        [
            // Zoogdieren herkennen
            "03bd11a4-1efe-5562-8226-1a9252d95f7a",
            // Beroemde kastelen en paleizen
            "840d1aec-9847-51fb-8734-8110f09bf4fc",
            // Beroemde schilderijen: Barok
            "da55d47f-25c9-5136-b5e0-f71a070ac4c3",
        ],
    ),
    (
        "pl",
        [
            // Rozpoznaj ssaki
            "a10c0399-429d-5c7c-a1de-37a3ed4d34e0",
            // Słynne mosty świata
            "dde9c38f-e021-5abb-9ccb-81a8f9a889e5",
            // Słynne obrazy: Barok
            "f25d0f9e-8be2-58db-9927-bc77322877d6",
        ],
    ),
    (
        "pt-br",
        [
            // Reconheça os mamíferos
            "ec72e4b1-030c-5e66-b481-bf1c2e54aa73",
            // Pontes famosas do mundo
            "37c44426-b64a-5edd-876f-19e3d046608a",
            // Pinturas famosas: Barroco
            "bee1f95a-8d1d-5142-b29f-b2b7646468cb",
        ],
    ),
];

/// Where the library has nothing like them in a language.
const OTHERWISE: &str = "en";

fn picks(locale: &str) -> Option<&'static [&'static str; SHOWN]> {
    PICKS
        .iter()
        .find(|(language, _)| *language == locale)
        .map(|(_, ids)| ids)
}

/// The quizzes picked for the language of `?locale=`. A library that doesn't have them shows
/// others: those people made first, and only ones with a picture, as a row of empty covers says
/// nothing.
///
/// # Errors
///
/// When the database can't be reached.
pub async fn ready_made<D: Database>(database: &D, asked: &str) -> Result<Vec<Quiz>, D::Error> {
    let params = Params::new(asked);
    let locale = params.get("locale").unwrap_or(OTHERWISE);
    let ids = picks(locale).or_else(|| picks(OTHERWISE)).into_iter().flatten();
    let picked = try_join_all(ids.map(|id| quiz(database, id))).await?;
    let picked: Vec<Quiz> = picked.into_iter().flatten().filter(has_cover).collect();
    if picked.len() == SHOWN {
        return Ok(picked);
    }

    let filters = Filters {
        languages: languages_of(locale, &languages(database).await?),
        ..Filters::default()
    };
    let community = Filters {
        community: true,
        ..filters.clone()
    };
    let (own, any) = try_join(
        search(database, "", &community, LOOKED_THROUGH, 0),
        search(database, "", &filters, LOOKED_THROUGH, 0),
    )
    .await?;
    let mut ids = HashSet::new();
    let found = own.results.into_iter().chain(any.results);
    let found = found.filter(|quiz| has_cover(quiz) && ids.insert(quiz.id.clone()));

    let mut subjects = HashSet::new();
    let (mut chosen, again): (Vec<_>, Vec<_>) = found.partition(|quiz| subjects.insert(quiz.subjects.first().cloned()));
    chosen.extend(again);
    chosen.truncate(SHOWN);
    Ok(chosen)
}

fn has_cover(quiz: &Quiz) -> bool {
    quiz.thumbnail.is_some()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::{Entry, Library};

    #[test]
    fn no_quiz_is_picked_twice() {
        let ids: Vec<_> = PICKS.iter().flat_map(|(_, ids)| ids).collect();
        assert_eq!(ids.iter().collect::<HashSet<_>>().len(), ids.len());
        assert!(picks(OTHERWISE).is_some());
    }

    async fn shown(library: &Library, locale: &str) -> Vec<String> {
        let quizzes = ready_made(library, &format!("locale={locale}")).await.unwrap();
        quizzes.into_iter().map(|quiz| quiz.id).collect()
    }

    #[tokio::test]
    async fn shows_what_was_picked_and_in_english_where_nothing_was() {
        let library = Library::new();
        for (language, ids) in PICKS {
            for id in ids {
                library.add(&Entry {
                    language,
                    cover: Some("a.png"),
                    ..Entry::new(id)
                });
            }
        }
        assert_eq!(shown(&library, "de").await, *picks("de").unwrap());
        assert_eq!(shown(&library, "eu").await, *picks("en").unwrap());
    }

    #[tokio::test]
    async fn shows_others_with_a_cover_and_each_on_another_subject_if_it_can() {
        let library = Library::new();
        for (id, subjects, cover, published) in [
            ("bare", "[]", None, "2026-01-05"),
            ("birds", r#"["Science"]"#, Some("a.png"), "2026-01-04"),
            ("bees", r#"["Science"]"#, Some("a.png"), "2026-01-03"),
            ("sums", r#"["Math"]"#, Some("a.png"), "2026-01-02"),
        ] {
            library.add(&Entry {
                subjects,
                cover,
                published,
                ..Entry::new(id)
            });
        }
        assert_eq!(shown(&library, "en").await, ["birds", "sums", "bees"]);
    }
}
