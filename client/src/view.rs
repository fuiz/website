//! What there is to draw, with everything a screen needs and nothing it doesn't.
//!
//! The website's TypeScript has these too: `build.sh` writes them down for it, from here.

use fuiz_protocol::{
    Media, TextOrMedia,
    game::{self, LeaderboardMessage, NameError, ScoreMessage, Verdict},
    slides::{
        Question, brainstorm, free_text, multiple_choice::AnswerMode, order::AxisLabels, pin, poll, scale, slider,
    },
};
use serde::{Deserialize, Serialize};
use serde_json::Value;

/// What a player looks at.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(tag = "kind")]
#[allow(clippy::large_enum_variant)] // There is only ever one.
pub enum PlayerView {
    /// There is no game to show.
    Error {
        /// Why not
        problem: Problem,
    },
    /// Choosing a name.
    NameChoose {
        /// Whether one was asked for, and the server hasn't said anything yet
        sending: bool,
        /// What was wrong with the last one
        error: Option<NameProblem>,
    },
    /// In, and waiting for the rest.
    Waiting {
        /// How many there were on coming in
        player_count: usize,
    },
    /// Choosing whom to play with.
    TeammatePicker(Picker),
    /// In a team, and waiting for the first slide.
    FindTeam {
        /// What the team is called
        team: String,
    },
    /// Something in the middle of the quiz.
    Slide {
        /// The slide's place in the quiz, counted from 0
        index: usize,
        /// How many slides that has
        count: usize,
        /// The player's points as far as they are known
        score: u64,
        /// The slide
        slide: SlideView,
    },
    /// Where the player stands after a slide.
    Score {
        /// The slide's place in the quiz, counted from 0
        index: usize,
        /// How many slides that has
        count: usize,
        /// The player's points as far as they are known
        score: u64,
        /// Where that puts them, unless the game keeps scores to itself
        standing: Option<ScoreMessage>,
    },
    /// The end of the game.
    Summary {
        /// How the player did, unless the game keeps that to itself
        score: Option<ScoreMessage>,
        /// What each slide brought
        points: Vec<u64>,
        /// The quiz that was played
        #[cfg_attr(feature = "ts", ts(as = "fuiz_quiz::Fuiz"))]
        config: Value,
    },
}

/// What the host looks at, and everyone else on the big screen.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(tag = "kind")]
pub enum HostView {
    /// The lobby.
    Lobby {
        /// Who has joined, or once there are teams, what those are called
        names: Vec<String>,
    },
    /// Something in the middle of the quiz.
    Slide {
        /// The slide's place in the quiz, counted from 0
        index: usize,
        /// How many slides that has
        count: usize,
        /// The slide
        slide: SlideView,
    },
    /// Everyone's points after a slide.
    Leaderboard {
        /// The slide's place in the quiz, counted from 0
        index: usize,
        /// How many slides that has
        count: usize,
        /// The points now and before the slide
        leaderboard: LeaderboardMessage<String>,
    },
    /// How the whole game went.
    Summary {
        /// How many were right on each slide, and how many could have been
        stats: Vec<(usize, usize)>,
        /// How many played
        player_count: usize,
        /// What each player or team earned on every slide
        results: Vec<(String, Vec<u64>)>,
        /// Who was on each team
        team_mapping: Vec<(String, Vec<String>)>,
        /// The quiz that was played
        #[cfg_attr(feature = "ts", ts(as = "fuiz_quiz::Fuiz"))]
        config: Value,
        /// How it was played
        #[cfg_attr(feature = "ts", ts(as = "fuiz_quiz::options::Options"))]
        options: Value,
    },
}

/// A slide, by how far it has got.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(tag = "phase")]
pub enum SlideView {
    /// What sort of question is coming.
    Announced {
        /// The most it can bring
        points_awarded: u64,
        /// What sort it is
        coming: Coming,
    },
    /// The question alone.
    Asked(Asked),
    /// The question, to be answered now.
    Open {
        /// What is asked
        asked: Asked,
        /// How many have answered. Players only hear this on coming in.
        answered_count: usize,
        /// What to answer it with
        task: Task,
    },
    /// How everyone did.
    Results {
        /// What was asked
        asked: Asked,
        /// How this player did. The host is no player, so they never answered.
        verdict: Verdict,
        /// How everyone did
        outcome: Outcome,
        /// Why the right answer is right
        explanation: Option<String>,
    },
    /// No question, but something to read.
    Info {
        /// What it is called
        title: String,
        /// What it says
        body: Option<String>,
        /// The picture that comes with it
        media: Option<Media<String>>,
    },
}

/// A question.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct Asked {
    /// What is asked
    pub question: String,
    /// The picture that comes with it
    pub media: Option<Media<String>>,
}

impl From<&Question<String>> for Asked {
    fn from(from: &Question<String>) -> Self {
        Self {
            question: from.question.clone(),
            media: from.media.clone(),
        }
    }
}

/// The sorts of questions, as far as they are told apart before one is asked.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(tag = "kind")]
#[allow(missing_docs)]
pub enum Coming {
    MultipleChoice { answer_mode: AnswerMode },
    TypeAnswer,
    Order,
    Slider,
    Scale { style: scale::Style },
    Poll,
    Pin { scored: bool },
    FreeText { mode: free_text::Mode },
    Brainstorm,
}

/// What a question is answered with. In each, `given` is what this player has answered so far,
/// which on the host's screen is nothing.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(tag = "kind")]
#[allow(missing_docs)]
pub enum Task {
    /// Some choices, of which one or more are right.
    MultipleChoice {
        /// One is `None` where the game keeps it off phones
        choices: Vec<Option<TextOrMedia<String>>>,
        answer_mode: AnswerMode,
        given: Option<Vec<usize>>,
    },
    /// Something to type.
    TypeAnswer { given: Option<String> },
    /// Things to put in order.
    Order {
        /// As they are shown at first
        items: Vec<String>,
        axis_labels: AxisLabels<String>,
        given: Option<Vec<String>>,
    },
    /// A number on a line.
    Slider {
        range: slider::Range,
        unit: Option<String>,
        given: Option<f64>,
    },
    /// How much something applies.
    Scale {
        points: Vec<i64>,
        labels: scale::Labels<String>,
        style: scale::Style,
        given: Option<f64>,
    },
    /// Some choices, none of them wrong.
    Poll {
        choices: Vec<TextOrMedia<String>>,
        given: Option<usize>,
    },
    /// A spot on the picture.
    Pin { given: Option<pin::Point> },
    /// Words of the players' own.
    FreeText {
        mode: free_text::Mode,
        max_entries: usize,
        max_entry_length: usize,
        given: Option<Vec<String>>,
    },
    /// The first half of a brainstorm.
    Ideas {
        /// Everyone's so far. Only the host hears of new ones.
        ideas: Vec<String>,
        max_ideas: usize,
        max_idea_length: usize,
        given: Option<Vec<String>>,
    },
    /// The second half of a brainstorm.
    Votes {
        /// What can be voted for
        ideas: Vec<String>,
        max_votes: usize,
        given: Option<Vec<usize>>,
    },
}

/// How everyone did. `given` is the same as in [`Task`].
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(tag = "kind")]
#[allow(missing_docs)]
pub enum Outcome {
    MultipleChoice {
        choices: Vec<ChoiceResult>,
        answer_mode: AnswerMode,
        /// How many answered, for those who were there then: with several picks each, adding
        /// those up doesn't tell
        answered_count: Option<usize>,
        given: Option<Vec<usize>>,
    },
    TypeAnswer {
        /// All that are right
        answers: Vec<String>,
        case_sensitive: bool,
        /// What was typed, and by how many
        results: Vec<(String, usize)>,
        given: Option<String>,
    },
    Order {
        /// In the right order
        items: Vec<String>,
        /// In the order they were shown in, which their colours go by
        shown: Vec<String>,
        axis_labels: AxisLabels<String>,
        /// How many got it right, and how many wrong
        results: (usize, usize),
        given: Option<Vec<String>>,
    },
    Slider {
        range: slider::Range,
        unit: Option<String>,
        /// The right number
        correct: f64,
        /// How far off still counts
        tolerance: f64,
        results: slider::Results,
        given: Option<f64>,
    },
    Scale {
        points: Vec<i64>,
        labels: scale::Labels<String>,
        style: scale::Style,
        results: scale::Results,
        given: Option<f64>,
    },
    Poll {
        choices: Vec<TextOrMedia<String>>,
        results: poll::Results,
        given: Option<usize>,
    },
    Pin {
        /// Where it should be, unless anywhere will do
        correct_area: Option<pin::Shape>,
        /// Only for the host
        results: Option<pin::Results>,
        given: Option<pin::Point>,
    },
    FreeText {
        mode: free_text::Mode,
        /// Only for the host
        results: Option<free_text::Results>,
        given: Option<Vec<String>>,
    },
    Brainstorm {
        results: brainstorm::Results,
        /// The ideas this player had
        ideas: Option<Vec<String>>,
        /// The ideas they voted for
        votes: Option<Vec<String>>,
    },
}

/// A choice and how it did.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct ChoiceResult {
    /// What it says
    pub content: TextOrMedia<String>,
    /// Whether it was right
    pub correct: bool,
    /// How many picked it
    pub count: usize,
}

/// What a question can be answered with. Which of these it takes is up to the question.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub enum Answer {
    /// One of the choices, by its place
    Pick(usize),
    /// Several of the choices or ideas, by their places
    Picks(Vec<usize>),
    /// What was typed
    Text(String),
    /// Several of those, or things in some order
    Texts(Vec<String>),
    /// On a slider or a scale
    Number(f64),
    /// On a picture
    Point(pin::Point),
}

/// Why there is no game to show.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub enum Problem {
    /// The host removed this player.
    Kicked,
    /// The game is over.
    Ended,
    /// No more players fit in.
    Full,
    /// The host let nobody else in.
    Locked,
    /// Whoever holds the connection knows: it has none.
    Connection,
    /// The server gave a reason this version doesn't know of.
    Other,
}

/// Why the last name asked for didn't work.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub enum NameProblem {
    /// The server said so.
    Refused(NameError),
    /// The request got lost with the connection.
    Lost,
}

/// Whom a player wants on their team.
#[derive(Debug, Clone, Default, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct Picker {
    /// How many can be chosen
    pub max_selection: usize,
    /// Those chosen
    pub selected: Vec<String>,
    /// Who the last search may have meant
    pub suggestions: Vec<String>,
    /// Whether it found nobody
    pub not_found: bool,
}

/// What there is to see while going through a quiz alone.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct PracticeView {
    /// The slide that is up, or nothing once all are done
    pub slide: Option<SlideView>,
    /// Which of them that is, counted from 0
    pub at: usize,
    /// How many there are to go through
    pub of: usize,
    /// Whether the next can come: this one was read or answered
    pub can_go_on: bool,
    /// The questions so far, without the one that is up
    pub recap: Vec<RecapEntry>,
    /// How many of those weren't quite right
    pub missed: usize,
}

/// A slide the player can look back at.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct RecapEntry {
    /// What the server says of it
    #[serde(flatten)]
    pub told: game::RecapEntry<String>,
    /// What there was to pick from, where that was some choices
    pub choices: Option<Vec<RecapChoice>>,
    /// Which colour and symbol the items of an order had, in the right order
    pub symbols: Option<Vec<usize>>,
}

/// One of the choices of a slide the player looks back at.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct RecapChoice {
    /// What it says
    pub content: TextOrMedia<String>,
    /// Whether it was right
    pub correct: bool,
}

impl From<game::RecapEntry<String>> for RecapEntry {
    fn from(told: game::RecapEntry<String>) -> Self {
        Self {
            told,
            choices: None,
            symbols: None,
        }
    }
}
