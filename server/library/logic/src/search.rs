//! Looks for quizzes.
//!
//! What was typed goes through the index over their words (`fuizzes_fts`, see `schema.sql`), titles
//! first. Without anything typed they are listed: those people made, newest first, then the others.

use std::sync::LazyLock;

use fuiz_protocol::library::{Grade, Page, Query, Quiz, Subject};
use futures_util::future::try_join;
use regex::Regex;
use serde::{Deserialize, Serialize};
use unicode_normalization::UnicodeNormalization;

use crate::{
    Database, Statement, Value,
    quiz::{COLUMNS, QuizRow},
};

/// What the quizzes have to be, whatever was typed.
#[derive(Debug, Clone, Default)]
pub(crate) struct Filters {
    /// Any of these, or all when it is empty. The same goes for the next two
    pub languages: Vec<String>,
    pub subjects: Vec<Subject>,
    pub grades: Vec<Grade>,
    /// Only those people made
    pub community: bool,
    /// The subject whose name was typed: what is on it is found as well
    pub named: Option<Subject>,
}

impl From<&Query> for Filters {
    fn from(query: &Query) -> Self {
        Self {
            languages: query.languages.clone(),
            subjects: query.subjects.clone(),
            grades: query.grades.clone(),
            community: query.community,
            named: None,
        }
    }
}

/// How well a word that matches says what a quiz is about, for each column of the index: title,
/// author, keywords, subjects, and what the picture shows.
const RANK: &str = "bm25(fuizzes_fts, 10.0, 2.0, 4.0, 3.0, 1.0)";

/// More words than anyone needs to find a quiz.
const MAX_WORDS: usize = 10;

fn pattern(pattern: &str) -> Regex {
    Regex::new(pattern).expect("it is written right below")
}

/// The words typed, with the marks that belong to their letters.
fn words_of(typed: &str) -> Vec<String> {
    static WORD: LazyLock<Regex> = LazyLock::new(|| pattern(r"[\p{L}\p{N}][\p{L}\p{N}\p{M}]*"));
    let typed: String = typed.nfkc().collect();
    let words = WORD.find_iter(&typed).take(MAX_WORDS);
    words.map(|word| word.as_str().to_owned()).collect()
}

/// A word as the index is asked for it. "Fussball" is also written "Fußball". In quotes, so that
/// nothing typed is taken for a part of the question itself.
fn quoted(word: &str, is_start: bool) -> String {
    static SS: LazyLock<Regex> = LazyLock::new(|| pattern("(?i)ss"));
    let quoted = |text: &str| format!("\"{text}\"{}", if is_start { "*" } else { "" });
    let other = if word.contains('ß') {
        word.replace('ß', "ss")
    } else {
        SS.replace_all(word, "ß").into_owned()
    };
    if other == word {
        quoted(word)
    } else {
        format!("({} OR {})", quoted(word), quoted(&other))
    }
}

/// Every word has to be there. The last may be the start of one, so that results follow typing.
fn as_typed(words: &[String]) -> String {
    let last = words.len().saturating_sub(1);
    let words: Vec<_> = words
        .iter()
        .enumerate()
        .map(|(i, word)| quoted(word, i == last))
        .collect();
    words.join(" AND ")
}

fn length(word: &str) -> usize {
    word.chars().count()
}

/// The start of a word that a misspelling or another ending of it most likely shares.
fn stem(word: &str) -> String {
    let length = length(word);
    if length < 5 {
        return word.to_owned();
    }
    word.chars().take((length * 3).div_ceil(5).clamp(4, 6)).collect()
}

/// Whether this is written without spaces, so that the index holds whole phrases as one word.
fn is_unspaced(typed: &str) -> bool {
    static UNSPACED: LazyLock<Regex> = LazyLock::new(|| {
        pattern(
            r"[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Khmer}\p{Script=Lao}\p{Script=Myanmar}]",
        )
    });
    UNSPACED.is_match(typed)
}

fn is_arabic(typed: &str) -> bool {
    static ARABIC: LazyLock<Regex> = LazyLock::new(|| pattern(r"\p{Script=Arabic}"));
    ARABIC.is_match(typed)
}

/// What people leave out or mix up when they type Arabic, and what takes its place: vowel marks,
/// the letter stretcher, and which form of alef, yeh and teh marbuta it is.
const ARABIC_FOLDS: [(char, &str); 18] = [
    ('\u{064B}', ""),
    ('\u{064C}', ""),
    ('\u{064D}', ""),
    ('\u{064E}', ""),
    ('\u{064F}', ""),
    ('\u{0650}', ""),
    ('\u{0651}', ""),
    ('\u{0652}', ""),
    ('\u{0670}', ""),
    ('\u{0640}', ""),
    ('\u{0623}', "\u{0627}"),
    ('\u{0625}', "\u{0627}"),
    ('\u{0622}', "\u{0627}"),
    ('\u{0671}', "\u{0627}"),
    ('\u{0649}', "\u{064A}"),
    ('\u{0629}', "\u{0647}"),
    // The yeh and kaf of Persian and Urdu keyboards
    ('\u{06CC}', "\u{064A}"),
    ('\u{06A9}', "\u{0643}"),
];

fn fold_arabic(text: &str) -> String {
    ARABIC_FOLDS
        .iter()
        .fold(text.to_owned(), |folded, (from, to)| folded.replace(*from, to))
}

/// The same, for the database to do.
fn folded_arabic(column: &str) -> String {
    ARABIC_FOLDS.iter().fold(column.to_owned(), |sql, (from, to)| {
        format!("replace({sql}, '{from}', '{to}')")
    })
}

/// The Arabic "the" is part of the word after it, which "history" leaves out of "the history".
fn without_article(word: &str) -> &str {
    match word.strip_prefix("\u{0627}\u{0644}") {
        Some(rest) if length(rest) >= 3 => rest,
        _ => word,
    }
}

/// Every two letters next to each other: words of most lengths, where no spaces tell them apart.
fn letter_pairs(word: &str) -> Vec<String> {
    let letters: Vec<char> = word.chars().collect();
    if letters.len() < 3 {
        return vec![word.to_owned()];
    }
    letters.windows(2).map(|pair| pair.iter().collect()).collect()
}

/// Each once, in the order they come in.
fn each_once(texts: impl IntoIterator<Item = String>) -> Vec<String> {
    let mut once = Vec::new();
    for text in texts {
        if !once.contains(&text) {
            once.push(text);
        }
    }
    once
}

/// One way to find what was typed.
#[derive(Debug, Clone, PartialEq, Eq)]
enum Way {
    /// List everything
    All,
    /// Ask the index
    Index(String),
    /// These are all somewhere in the title or the keywords, also inside of words. Or the index
    /// has an answer to the question.
    Inside {
        texts: Vec<String>,
        index: Option<String>,
        /// Without what [`fold_arabic`] leaves out
        arabic: bool,
    },
    /// At least half of these are there, the more the better
    Some(Vec<String>),
}

/// The ways to look for what was typed, to try until one finds something, and whether what it
/// finds only comes close. First as typed, then inside longer words ("Wissenschaft" in
/// "Naturwissenschaft"), then with other endings and small misspellings, then with only some of
/// the words ("planets quiz").
fn ways(typed: &str, named: Option<Subject>) -> Vec<(Way, bool)> {
    if typed.is_empty() {
        return vec![(Way::All, false)];
    }
    let words = words_of(typed);
    if words.is_empty() {
        // Only signs, such as an emoji
        let inside = Way::Inside {
            texts: vec![typed.to_owned()],
            index: None,
            arabic: false,
        };
        return vec![(inside, false)];
    }
    let mut exact = as_typed(&words);
    if let Some(subject) = named {
        exact = format!("({exact}) OR subjects : \"{}\"", name(subject));
    }
    let lower: Vec<String> = words.iter().map(|word| word.to_lowercase()).collect();

    if is_unspaced(typed) {
        let pairs = each_once(lower.iter().flat_map(|word| letter_pairs(word)));
        let pairs: Vec<_> = pairs.into_iter().take(20).collect();
        let inside = Way::Inside {
            texts: lower,
            index: Some(exact),
            arabic: false,
        };
        let mut ways = vec![(inside, false)];
        if pairs.len() > 1 {
            ways.push((Way::Some(pairs), true));
        }
        return ways;
    }

    let mut ways = Vec::new();
    if is_arabic(typed) {
        // The index splits words at their vowel marks, so it only finds them with the same ones
        let texts: Vec<_> = lower
            .iter()
            .map(|word| fold_arabic(word))
            .filter(|word| !word.is_empty())
            .collect();
        let bare: Vec<_> = texts.iter().map(|word| without_article(word).to_owned()).collect();
        let changed = bare != texts;
        ways.push((
            Way::Inside {
                texts,
                index: Some(exact),
                arabic: true,
            },
            false,
        ));
        if changed {
            ways.push((
                Way::Inside {
                    texts: bare,
                    index: None,
                    arabic: true,
                },
                true,
            ));
        }
    } else {
        ways.push((Way::Index(exact), false));
    }

    let is_long = |word: &String| length(word) > 3;
    let stems: Vec<_> = lower.iter().map(|word| quoted(&stem(word), is_long(word))).collect();
    let telling: Vec<_> = lower
        .iter()
        .zip(&stems)
        .filter(|(word, _)| is_long(word))
        .map(|(_, stem)| stem.clone())
        .collect();
    if telling.len() == lower.len() {
        let inside = Way::Inside {
            texts: lower,
            index: None,
            arabic: false,
        };
        ways.push((inside, true));
    }
    if !telling.is_empty() {
        ways.push((Way::Index(stems.join(" AND ")), true));
        if stems.len() > 1 {
            ways.push((Way::Index(telling.join(" OR ")), true));
        }
    }
    ways
}

/// How a subject or a grade is written in the database, which is how it is in JSON.
fn name(value: impl Serialize) -> String {
    match serde_json::to_value(value) {
        Ok(serde_json::Value::String(name)) => name,
        _ => String::new(),
    }
}

/// Which rows of `fuizzes f` are wanted.
#[derive(Default)]
struct Where {
    /// All of these are so
    conditions: Vec<String>,
    /// For the `?` in them, in order
    values: Vec<Value>,
}

impl Where {
    fn new(filters: &Filters) -> Self {
        let mut wanted = Self::default();
        wanted.any("f.language = ?", filters.languages.iter().cloned());
        let listed = |name: String| format!("%\"{name}\"%");
        wanted.any("f.subjects LIKE ?", filters.subjects.iter().map(|s| listed(name(s))));
        wanted.any("f.grades LIKE ?", filters.grades.iter().map(|g| listed(name(g))));
        if filters.community {
            wanted.conditions.push("f.generated = 0".to_owned());
        }
        wanted
    }

    /// The condition holds for one of the values, if there are any.
    fn any(&mut self, condition: &str, values: impl Iterator<Item = String>) {
        let before = self.values.len();
        self.values.extend(values.map(Value::Text));
        let count = self.values.len() - before;
        if count > 0 {
            self.conditions
                .push(format!("({})", vec![condition; count].join(" OR ")));
        }
    }

    fn and(&mut self, condition: String, values: impl IntoIterator<Item = Value>) {
        self.conditions.push(condition);
        self.values.extend(values);
    }

    fn sql(&self) -> String {
        if self.conditions.is_empty() {
            String::new()
        } else {
            format!("WHERE {}", self.conditions.join(" AND "))
        }
    }
}

/// What finds the quizzes: those of one page, and how many there are.
fn statements(way: &Way, filters: &Filters, limit: u32, offset: u32) -> (Statement, Statement) {
    /// Whether each text is there. `LIKE` would do, but Cloudflare takes only short ones.
    fn has(sql: &str, texts: &[String]) -> String {
        vec![format!("instr({sql}, ?) > 0"); texts.len()].join(" AND ")
    }
    fn values(texts: &[String]) -> impl Iterator<Item = Value> {
        texts.iter().cloned().map(Value::Text)
    }
    const WORDS: &str = "f.title || ' ' || coalesce(f.keywords, '')";

    let mut wanted = Where::new(filters);
    let mut from = "fuizzes f";
    let mut order = "f.generated, f.published_at DESC, f.id".to_owned();
    // For the `?` in the order
    let mut order_values = Vec::new();
    match way {
        Way::All => {}
        Way::Index(question) => {
            from = "fuizzes_fts JOIN fuizzes f ON f.rowid = fuizzes_fts.rowid";
            wanted.and("fuizzes_fts MATCH ?".to_owned(), [Value::from(question.as_str())]);
            order = format!("{RANK}, f.published_at DESC");
        }
        Way::Inside { texts, index, arabic } => {
            let text = |sql: &str| {
                let lower = format!("lower({sql})");
                if *arabic { folded_arabic(&lower) } else { lower }
            };
            let mut matches = has(&text(WORDS), texts);
            if let Some(question) = index {
                matches =
                    format!("(f.rowid IN (SELECT rowid FROM fuizzes_fts WHERE fuizzes_fts MATCH ?) OR ({matches}))");
                wanted.values.push(question.as_str().into());
            }
            wanted.and(matches, values(texts));
            order = format!("({}) DESC, {order}", has(&text("f.title"), texts));
            order_values.extend(values(texts));
        }
        Way::Some(texts) => {
            let found = vec![format!("(instr(lower({WORDS}), ?) > 0)"); texts.len()].join(" + ");
            let half = texts.len().div_ceil(2) as u32;
            wanted.and(format!("({found}) >= ?"), values(texts).chain([half.into()]));
            order = format!("({found}) DESC, {order}");
            order_values.extend(values(texts));
        }
    }

    let which = wanted.sql();
    let count = Statement {
        sql: format!("SELECT COUNT(*) AS count FROM {from} {which}"),
        values: wanted.values.clone(),
    };
    let page = Statement {
        sql: format!("SELECT {COLUMNS} FROM {from} {which} ORDER BY {order} LIMIT ? OFFSET ?"),
        values: [wanted.values, order_values, vec![limit.into(), offset.into()]].concat(),
    };
    (page, count)
}

/// The quizzes that match, best first.
pub(crate) async fn search<D: Database>(
    database: &D,
    typed: &str,
    filters: &Filters,
    limit: u32,
    offset: u32,
) -> Result<Page, D::Error> {
    #[derive(Deserialize)]
    struct Count {
        count: u32,
    }
    for (way, close) in ways(typed, filters.named) {
        let (page, count) = statements(&way, filters, limit, offset);
        let (rows, counts) = try_join(database.rows::<QuizRow>(page), database.rows::<Count>(count)).await?;
        let total = counts.first().map_or(0, |count| count.count);
        if total > 0 {
            let results = rows.into_iter().map(Quiz::from).collect();
            return Ok(Page { results, total, close });
        }
    }
    Ok(Page::default())
}

/// How many quizzes there are on a subject.
#[derive(Debug, PartialEq, Eq, Deserialize)]
pub(crate) struct SubjectCount {
    pub subject: String,
    pub count: u32,
}

/// How many there are on each subject, most first.
pub(crate) async fn subject_counts<D: Database>(
    database: &D,
    filters: &Filters,
) -> Result<Vec<SubjectCount>, D::Error> {
    let mut wanted = Where::new(filters);
    wanted.and("j.value IS NOT NULL".to_owned(), []);
    let sql = format!(
        "SELECT j.value AS subject, COUNT(*) AS count FROM fuizzes f, json_each(f.subjects) j {} \
         GROUP BY j.value ORDER BY count DESC, subject",
        wanted.sql()
    );
    let values = wanted.values;
    database.rows(Statement { sql, values }).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::{Entry, Library};

    /// Finds quizzes by their ids.
    async fn find(library: &Library, typed: &str, filters: &Filters) -> (Vec<String>, bool) {
        let page = search(library, typed, filters, 24, 0).await.unwrap();
        assert_eq!(page.total as usize, page.results.len());
        (page.results.into_iter().map(|quiz| quiz.id).collect(), page.close)
    }

    async fn ids(library: &Library, typed: &str) -> Vec<String> {
        find(library, typed, &Filters::default()).await.0
    }

    /// Titles in a language, each with its id.
    fn titles(language: &'static str, titles: &[(&str, &'static str)]) -> Library {
        let library = Library::new();
        for &(id, title) in titles {
            library.add(&Entry {
                title,
                language,
                ..Entry::new(id)
            });
        }
        library
    }

    #[test]
    fn nothing_typed_is_taken_for_a_part_of_the_question() {
        let question = |typed| as_typed(&words_of(typed));
        assert_eq!(question("roman hist"), r#""roman" AND "hist"*"#);
        assert_eq!(
            question("title:x OR \"y\" NEAR(z)"),
            r#""title" AND "x" AND "OR" AND "y" AND "NEAR" AND "z"*"#
        );
        assert_eq!(words_of("*** ---"), [""; 0]);
    }

    #[tokio::test]
    async fn titles_come_before_keywords() {
        let library = titles("en", &[("title", "World History"), ("other", "Fractions")]);
        library.add(&Entry {
            keywords: r#"["history"]"#,
            ..Entry::new("keyword")
        });
        assert_eq!(ids(&library, "history").await, ["title", "keyword"]);
    }

    #[tokio::test]
    async fn words_are_found_by_their_start_and_not_inside_others() {
        let library = titles("en", &[("art", "Modern art"), ("party", "Party games")]);
        assert_eq!(ids(&library, "art").await, ["art"]);
        assert_eq!(ids(&library, "par").await, ["party"]);
    }

    #[tokio::test]
    async fn accents_and_the_german_ss_make_no_difference() {
        let library = titles("fr", &[("ecole", "L'école primaire"), ("ball", "Fußball")]);
        for typed in ["ecole", "École"] {
            assert_eq!(ids(&library, typed).await, ["ecole"]);
        }
        for typed in ["fussball", "Fußball"] {
            assert_eq!(ids(&library, typed).await, ["ball"]);
        }
    }

    #[tokio::test]
    async fn something_close_is_found_when_nothing_is_as_typed() {
        let library = titles(
            "en",
            &[
                ("volcano", "Volcano facts"),
                ("dinosaur", "The last dinosaurs"),
                ("nature", "Naturwissenschaften"),
            ],
        );
        for (typed, id) in [
            ("volcanoes", "volcano"),
            ("dinosuar", "dinosaur"),
            ("wissenschaft", "nature"),
            ("volcano quiz", "volcano"),
            ("quiz about dinosaurs", "dinosaur"),
        ] {
            let found = find(&library, typed, &Filters::default()).await;
            assert_eq!(found, (vec![id.to_owned()], true), "{typed}");
        }
        assert!(!find(&library, "volcano", &Filters::default()).await.1);
        assert_eq!(ids(&library, "zebra").await, [""; 0]);
        let german = Filters {
            languages: vec!["de".to_owned()],
            ..Filters::default()
        };
        assert_eq!(find(&library, "volcanoes", &german).await.0, [""; 0]);
    }

    #[tokio::test]
    async fn words_are_found_where_no_spaces_are_between_them() {
        let library = titles("zh-cn", &[("china", "中国历史小测验"), ("planets", "太阳系的行星")]);
        assert_eq!(ids(&library, "历史").await, ["china"]);
        assert_eq!(ids(&library, "中国 历史").await, ["china"]);
        assert_eq!(ids(&library, "地理").await, [""; 0]);
        let found = find(&library, "太阳系测试", &Filters::default()).await;
        assert_eq!(found, (vec!["planets".to_owned()], true));
    }

    #[tokio::test]
    async fn a_subject_is_found_by_its_name_after_the_titles_with_it() {
        let library = Library::new();
        library.add(&Entry {
            title: "植物",
            subjects: r#"["Science"]"#,
            ..Entry::new("plants")
        });
        library.add(&Entry {
            title: "小学科学",
            generated: true,
            ..Entry::new("title")
        });
        let science = Filters {
            named: Some(Subject::Science),
            ..Filters::default()
        };
        assert_eq!(find(&library, "科学", &science).await.0, ["title", "plants"]);
    }

    #[tokio::test]
    async fn signs_alone_do_not_find_everything() {
        let library = titles("en", &[("plain", "Plain"), ("party", "Party 🎉")]);
        assert_eq!(ids(&library, "???").await, [""; 0]);
        assert_eq!(ids(&library, "🎉").await, ["party"]);
    }

    #[tokio::test]
    async fn everything_asked_for_has_to_be_so() {
        let library = Library::new();
        for (id, language, subjects, grades, generated) in [
            ("en", "en", r#"["Geography"]"#, r#"["University","Other"]"#, false),
            ("de", "de", r#"["Geography"]"#, "[]", false),
            ("math", "en", r#"["Math","Social Studies"]"#, "[]", true),
        ] {
            library.add(&Entry {
                title: "Rivers",
                language,
                subjects,
                grades,
                generated,
                ..Entry::new(id)
            });
        }
        let filters = |languages: &[&str], subjects: &[Subject], grades: &[Grade], community| Filters {
            languages: languages.iter().map(|&language| language.to_owned()).collect(),
            subjects: subjects.to_vec(),
            grades: grades.to_vec(),
            community,
            named: None,
        };
        for (filters, expected) in [
            (filters(&["en"], &[Subject::Geography], &[], false), vec!["en"]),
            (filters(&["de"], &[], &[], false), vec!["de"]),
            (filters(&[], &[Subject::SocialStudies], &[], false), vec!["math"]),
            (filters(&[], &[], &[Grade::Other], false), vec!["en"]),
            (filters(&[], &[], &[], true), vec!["de", "en"]),
            (
                filters(&["en", "de"], &[Subject::Math, Subject::Geography], &[], false),
                vec!["de", "en", "math"],
            ),
        ] {
            for typed in ["", "rivers"] {
                let mut found = find(&library, typed, &filters).await.0;
                found.sort();
                assert_eq!(found, expected, "{typed} {filters:?}");
            }
        }
    }

    #[tokio::test]
    async fn without_a_search_peoples_own_come_first_and_then_the_newest() {
        let library = Library::new();
        for (id, published, generated) in [
            ("new-generated", "2026-03-01", true),
            ("old", "2025-01-01", false),
            ("new", "2026-01-01", false),
        ] {
            library.add(&Entry {
                generated,
                published,
                ..Entry::new(id)
            });
        }
        assert_eq!(ids(&library, "").await, ["new", "old", "new-generated"]);
    }

    #[tokio::test]
    async fn subjects_are_counted_among_what_is_asked_for() {
        let library = Library::new();
        for (id, language, subjects) in [
            ("a", "en", r#"["Science","Math"]"#),
            ("b", "en", r#"["Science"]"#),
            ("c", "de", r#"["Science"]"#),
            ("d", "en", "[]"),
        ] {
            library.add(&Entry {
                language,
                subjects,
                ..Entry::new(id)
            });
        }
        let english = Filters {
            languages: vec!["en".to_owned()],
            ..Filters::default()
        };
        let count = |subject: &str, count| SubjectCount {
            subject: subject.to_owned(),
            count,
        };
        assert_eq!(
            subject_counts(&library, &english).await.unwrap(),
            [count("Science", 2), count("Math", 1)]
        );
    }

    #[tokio::test]
    async fn arabic_is_found_however_it_is_typed() {
        for (title, typed, close) in [
            ("مَدْرَسَةُ العُلُومِ", "مدرسة العلوم", false),
            ("مدرسة العلوم", "مَدْرَسَة", false),
            // With another form of a letter
            ("أسئلة إسلامية", "اسئله", false),
            // On a Persian keyboard
            ("كيمياء", "کیمیاء", false),
            // With an article
            ("تاريخ الجزائر", "التاريخ", true),
        ] {
            let library = titles("ar", &[("wanted", title), ("other", "كرة القدم")]);
            let found = find(&library, typed, &Filters::default()).await;
            assert_eq!(found, (vec!["wanted".to_owned()], close), "{typed}");
        }
    }

    #[tokio::test]
    async fn arabic_authors_are_found_after_titles() {
        let library = Library::new();
        library.add(&Entry {
            author: "علوم",
            published: "2026-05-01",
            ..Entry::new("author")
        });
        library.add(&Entry {
            title: "عُلوم",
            generated: true,
            ..Entry::new("title")
        });
        assert_eq!(ids(&library, "علوم").await, ["title", "author"]);
    }
}
