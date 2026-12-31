//! What the library server answers with: published quizzes, and free pictures to make one with.

use serde::{Deserialize, Serialize};

/// What a quiz in the library is about.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[allow(missing_docs)]
pub enum Subject {
    Art,
    Business,
    #[serde(rename = "Computer Science")]
    ComputerScience,
    #[serde(rename = "Culture and Traditions")]
    CultureAndTraditions,
    #[serde(rename = "English Language Arts")]
    EnglishLanguageArts,
    #[serde(rename = "Film and TV")]
    FilmAndTv,
    Finance,
    Games,
    #[serde(rename = "General Knowledge")]
    GeneralKnowledge,
    Geography,
    History,
    Languages,
    Law,
    Math,
    Music,
    Science,
    Seasonal,
    #[serde(rename = "Social Emotional Learning")]
    SocialEmotionalLearning,
    #[serde(rename = "Social Studies")]
    SocialStudies,
    Sports,
    Trivia,
}

/// Who a quiz in the library is for.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[allow(missing_docs)]
pub enum Grade {
    University,
    #[serde(rename = "Secondary-School")]
    SecondarySchool,
    #[serde(rename = "Primary-School")]
    PrimarySchool,
    Other,
}

/// What is said of a quiz where many are listed. Its questions are asked for apart.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(rename = "LibraryQuiz"))]
pub struct Quiz {
    /// Also its address in the library
    pub id: String,
    /// Another one whenever it changes
    pub version: Option<String>,
    /// Its title
    pub title: String,
    /// Who made it, in their own words
    pub author: String,
    /// The language it is in, such as `pt`
    pub language: String,
    /// What it is about. Not all of them have to be a [`Subject`]
    pub subjects: Vec<String>,
    /// Who it is for. Not all of them have to be a [`Grade`]
    pub grades: Vec<String>,
    /// How many slides it has
    pub slides_count: u32,
    /// Where its picture is, on the same address as this
    pub thumbnail: Option<String>,
    /// What that shows, for whoever can't see it
    pub thumbnail_alt: Option<String>,
    /// Under which licence it may be used, such as `CC BY-SA 4.0`
    pub license: Option<String>,
    /// Made from open data rather than written by its author
    pub generated: bool,
}

/// What was asked of the library.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(rename = "LibraryQuery"))]
pub struct Query {
    /// Words to look for
    pub term: String,
    /// Any of these, or all when it is empty. The same goes for the next two
    pub languages: Vec<String>,
    /// What it is about
    pub subjects: Vec<Subject>,
    /// Who it is for
    pub grades: Vec<Grade>,
    /// Only those people made
    pub community: bool,
}

/// Quizzes on one subject.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(rename = "LibraryRow"))]
pub struct Row {
    /// Nothing for the row of those people made
    pub subject: Option<Subject>,
    /// How many there are
    pub total: u32,
    /// The first few of them
    pub quizzes: Vec<Quiz>,
}

/// Some of the quizzes that were found.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(rename = "LibraryPage"))]
pub struct Page {
    /// Best first
    pub results: Vec<Quiz>,
    /// How many there are over all pages
    pub total: u32,
    /// Nothing matches what was typed. These come close to it
    pub close: bool,
}

/// The library as someone enters it, or what they searched for.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(rename = "LibraryListing"))]
pub struct Listing {
    /// How the question was understood. Its languages are the visitor's unless they said others
    pub query: Query,
    /// Every language there are quizzes in
    #[serde(rename = "availableLanguages")]
    pub available_languages: Vec<String>,
    /// A row for each subject, when nothing in particular was asked for
    pub rows: Option<Vec<Row>>,
    /// What was found otherwise
    #[serde(flatten)]
    pub page: Page,
}

/// What there is on this server, as not everyone who runs one sets up all of it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(rename = "LibraryOffers"))]
pub struct Offers {
    /// Published quizzes
    pub library: bool,
    /// A search for free pictures
    pub pictures: bool,
    /// Somewhere to log in, and send a quiz to the library
    pub publishing: bool,
}

/// A picture free of any rights, so that nobody has to be credited for it.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct FoundPicture {
    /// What it is called
    pub title: String,
    /// Its width over its height
    pub shape: f64,
    /// Where it is, to pick it from the others. Any site may read it, and the next
    pub small: String,
    /// Where it is, to put into a quiz
    pub large: String,
}

/// Some of the pictures that were found.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct FoundPictures {
    /// Best first
    pub pictures: Vec<FoundPicture>,
    /// There is another page after this one
    pub more: bool,
}

/// Who is logged in to publish.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(rename = "PublishingAccount"))]
pub struct Account {
    /// What they call themselves
    pub name: String,
}

/// Whether there is a reason not to publish a quiz.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct PublishCheck {
    /// One like it in the library
    pub in_library: Option<FoundInLibrary>,
    /// Where it waits to be let in, as it was sent already
    pub waiting: Option<String>,
}

/// A quiz in the library with questions of one that is about to be published.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct FoundInLibrary {
    /// The one in the library
    pub quiz: Quiz,
    /// Every question is in it, rather than most of them
    pub all: bool,
}

/// How far publishing a quiz has come. Each is sent on a line of its own once it starts, and the
/// last two end it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "kebab-case")]
pub enum Publishing {
    /// Words to find it by
    Keywords,
    /// A copy of the library's repository, in their account
    Fork,
    /// A place in there for the quiz
    Branch,
    /// The quiz and its pictures
    Files,
    /// The request to take it into the library
    MergeRequest,
    /// It is sent, and this is where to follow it
    Done(String),
    /// It didn't work. Trying again goes on from where it stopped
    Failed,
}
