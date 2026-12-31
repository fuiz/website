//! What the library shows for a question.

use std::collections::HashSet;

use fuiz_protocol::library::{Listing, Page, Query, Quiz, Row, Subject};
use futures_util::future::{try_join, try_join_all};

use crate::{
    Database,
    query::{self, Params},
    quiz::languages,
    search::{Filters, search, subject_counts},
};

/// Quizzes that come at a time.
const PAGE: u32 = 24;

/// Every page costs a look through all before it. Past this, search for something narrower.
const MAX_OFFSET: u32 = 2400;

/// Rows shown to someone who just looks around: the subjects there is the most on.
const ROWS: usize = 6;
/// Quizzes in each.
const ROW: usize = 12;

/// The subject that was searched for by its name, which only the page knows in every language.
fn named(params: &Params) -> Option<Subject> {
    params.get("named").and_then(query::named)
}

/// What the library shows for what comes after the `?` of an address. Rows by subject where that
/// asks for nothing in particular, and otherwise the first page of what was found.
///
/// # Errors
///
/// When the database can't be reached.
pub async fn browse<D: Database>(database: &D, asked: &str) -> Result<Listing, D::Error> {
    let params = Params::new(asked);
    let available_languages = languages(database).await?;
    let query = query::read(&params, &available_languages);

    let just_looking =
        query.term.is_empty() && query.subjects.is_empty() && query.grades.is_empty() && !query.community;
    let (rows, page) = if just_looking {
        (Some(rows(database, &query).await?), Page::default())
    } else {
        let filters = Filters {
            named: named(&params),
            ..Filters::from(&query)
        };
        (None, search(database, &query.term, &filters, PAGE, 0).await?)
    };
    Ok(Listing {
        query,
        available_languages,
        rows,
        page,
    })
}

/// A page further on in what was found, from the `offset` that is asked for.
///
/// # Errors
///
/// When the database can't be reached.
pub async fn more<D: Database>(database: &D, asked: &str) -> Result<Page, D::Error> {
    let params = Params::new(asked);
    let query = query::read(&params, &languages(database).await?);
    let offset = params.get("offset").and_then(|offset| offset.parse().ok());
    let filters = Filters {
        named: named(&params),
        ..Filters::from(&query)
    };
    search(
        database,
        &query.term,
        &filters,
        PAGE,
        offset.unwrap_or(0).min(MAX_OFFSET),
    )
    .await
}

async fn rows<D: Database>(database: &D, query: &Query) -> Result<Vec<Row>, D::Error> {
    let filters = Filters::from(query);
    let community = Filters {
        community: true,
        ..filters.clone()
    };
    let (community, counts) = try_join(
        search(database, "", &community, ROW as u32, 0),
        subject_counts(database, &filters),
    )
    .await?;

    let subjects: Vec<(Subject, u32)> = counts
        .into_iter()
        .filter_map(|count| Some((query::named(&count.subject)?, count.count)))
        .take(ROWS)
        .collect();
    let found = try_join_all(subjects.iter().map(async |&(subject, _)| {
        let filters = Filters {
            subjects: vec![subject],
            ..filters.clone()
        };
        search(database, "", &filters, ROW as u32 * 2, 0).await
    }))
    .await?;

    let mut shown: HashSet<String> = ids(&community.results).collect();
    let mut rows = Vec::new();
    if community.total > 0 {
        rows.push(Row {
            subject: None,
            total: community.total,
            quizzes: community.results,
        });
    }
    for ((subject, total), found) in subjects.into_iter().zip(found) {
        // First those that aren't in a row above. The others fill the rest, so that a row is never
        // empty while there is something on its subject.
        let (again, mut quizzes): (Vec<_>, Vec<_>) =
            found.results.into_iter().partition(|quiz| shown.contains(&quiz.id));
        quizzes.extend(again);
        quizzes.truncate(ROW);
        shown.extend(ids(&quizzes));
        rows.push(Row {
            subject: Some(subject),
            total,
            quizzes,
        });
    }
    Ok(rows)
}

fn ids(quizzes: &[Quiz]) -> impl Iterator<Item = String> {
    quizzes.iter().map(|quiz| quiz.id.clone())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::{Entry, Library};

    #[tokio::test]
    async fn someone_who_looks_around_gets_a_row_for_each_subject() {
        let library = Library::new();
        library.add(&Entry {
            subjects: r#"["Science"]"#,
            ..Entry::new("own")
        });
        for id in ["a", "b"] {
            library.add(&Entry {
                subjects: r#"["Science","Math"]"#,
                generated: true,
                ..Entry::new(id)
            });
        }
        library.add(&Entry {
            subjects: r#"["Underwater Basketry"]"#,
            ..Entry::new("odd")
        });

        let listing = browse(&library, "locale=en").await.unwrap();
        assert_eq!(listing.available_languages, ["en"]);
        let rows: Vec<_> = listing
            .rows
            .unwrap()
            .into_iter()
            .map(|row| (row.subject, row.total, ids(&row.quizzes).collect::<Vec<_>>()))
            .collect();
        let row =
            |subject, total, ids: &[&str]| (subject, total, ids.iter().map(|&id| id.to_owned()).collect::<Vec<_>>());
        assert_eq!(
            rows,
            [
                row(None, 2, &["odd", "own"]),
                // What is in a row above comes last
                row(Some(Subject::Science), 3, &["a", "b", "own"]),
                row(Some(Subject::Math), 2, &["a", "b"]),
            ]
        );
    }

    #[tokio::test]
    async fn someone_who_asks_for_something_gets_pages_of_it() {
        let library = Library::new();
        for number in 0..30 {
            library.add(&Entry {
                title: "Rivers",
                ..Entry::new(&format!("{number:02}"))
            });
        }
        library.add(&Entry {
            title: "Mountains",
            ..Entry::new("other")
        });

        let listing = browse(&library, "q=rivers").await.unwrap();
        assert_eq!(listing.rows, None);
        assert_eq!((listing.page.results.len(), listing.page.total), (24, 30));

        let next = more(&library, "q=rivers&offset=24").await.unwrap();
        assert_eq!((next.results.len(), next.total), (6, 30));
        // One that is no number is as good as none
        assert_eq!(more(&library, "q=rivers&offset=x").await.unwrap(), listing.page);
    }

    #[tokio::test]
    async fn the_name_of_a_subject_finds_what_is_on_it() {
        let library = Library::new();
        library.add(&Entry {
            title: "Römische Kaiser",
            subjects: r#"["History"]"#,
            ..Entry::new("rome")
        });
        let ids = async |asked| ids(&browse(&library, asked).await.unwrap().page.results).collect::<Vec<_>>();
        assert_eq!(ids("q=Geschichte&named=History").await, ["rome"]);
        assert_eq!(ids("q=Geschichte").await, [""; 0]);
    }
}
