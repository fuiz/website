//! One quiz in the library.

use fuiz_protocol::library::Quiz;
use serde::Deserialize;

use crate::{Broken, Host, Statement, images};

/// The columns a [`QuizRow`] is made of, of the table called `f`.
pub(crate) const COLUMNS: &str = "f.id, f.title, f.author, f.language, f.subjects, f.grades, f.slides_count, \
    f.thumbnail_file, f.thumbnail_alt, f.license, f.generated, f.git_commit_sha";

/// A quiz as it is in the database.
#[derive(Deserialize)]
pub(crate) struct QuizRow {
    id: String,
    title: String,
    author: String,
    language: String,
    /// Lists, as JSON
    subjects: Option<String>,
    grades: Option<String>,
    slides_count: u32,
    /// The name of one of its pictures
    thumbnail_file: Option<String>,
    thumbnail_alt: Option<String>,
    license: Option<String>,
    generated: u8,
    git_commit_sha: Option<String>,
}

fn list(json: Option<String>) -> Vec<String> {
    json.and_then(|json| serde_json::from_str(&json).ok())
        .unwrap_or_default()
}

impl From<QuizRow> for Quiz {
    fn from(row: QuizRow) -> Self {
        let version = row.git_commit_sha;
        Self {
            thumbnail: row
                .thumbnail_file
                .map(|file| images::address(&row.id, &file, version.as_deref())),
            id: row.id,
            version,
            title: row.title,
            author: row.author,
            language: row.language,
            subjects: list(row.subjects),
            grades: list(row.grades),
            slides_count: row.slides_count,
            thumbnail_alt: row.thumbnail_alt,
            license: row.license,
            generated: row.generated == 1,
        }
    }
}

/// Whether there is anything in the library.
pub(crate) async fn exists(database: &impl Host) -> Result<bool, Broken> {
    #[derive(Deserialize)]
    struct Found {}
    let sql = "SELECT 1 FROM fuizzes LIMIT 1".to_owned();
    let found: Vec<Found> = database.rows(Statement::new(sql, [])).await?;
    Ok(!found.is_empty())
}

/// The quiz with this id.
pub(crate) async fn quiz(database: &impl Host, id: &str) -> Result<Option<Quiz>, Broken> {
    let statement = Statement {
        sql: format!("SELECT {COLUMNS} FROM fuizzes f WHERE f.id = ?"),
        values: vec![id.into()],
    };
    Ok(database.rows::<QuizRow>(statement).await?.pop().map(Quiz::from))
}

/// Every language there are quizzes in.
pub(crate) async fn languages(database: &impl Host) -> Result<Vec<String>, Broken> {
    #[derive(Deserialize)]
    struct Row {
        language: String,
    }
    let sql = "SELECT DISTINCT language FROM fuizzes WHERE language <> '' ORDER BY language".to_owned();
    let rows: Vec<Row> = database.rows(Statement::new(sql, [])).await?;
    Ok(rows.into_iter().map(|row| row.language).collect())
}
