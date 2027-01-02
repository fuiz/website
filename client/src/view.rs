//! What there is to draw, with everything a screen needs and nothing it doesn't.
//!
//! The website's TypeScript has these too: `build.sh` writes them down for it, from here.

use serde::{Deserialize, Serialize};

// Everything in here that is the same in a message or a quiz, so that an app finds it all in one
// place, by the names the website has for it.
pub use fuiz_protocol::{
    game::NameError,
    slides::{
        brainstorm::TakenPart,
        free_text::Mode as FreeTextMode,
        multiple_choice::AnswerMode,
        pin::{Point as PinPoint, Shape as PinShape},
        scale::Style as ScaleStyle,
        slider::Range as SliderRange,
    },
};
pub use fuiz_quiz::{
    Image, Media, SlideConfig, TextOrMedia, Verdict, options::Options, order::AxisLabels, scale::Labels as ScaleLabels,
    settings::Settings as Limits, slider,
};

pub use crate::{quiz::Quiz, told::*};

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
        player_count: u32,
    },
    /// Choosing whom to play with.
    TeammatePicker {
        /// How many can be chosen
        max_selection: u32,
        /// Those chosen
        selected: Vec<String>,
        /// Who the last search may have meant
        suggestions: Vec<String>,
        /// Whether it found nobody
        not_found: bool,
    },
    /// In a team, and waiting for the first slide.
    FindTeam {
        /// What the team is called
        team: String,
    },
    /// Something in the middle of the quiz.
    Slide {
        /// The slide's place in the quiz, counted from 0
        index: u32,
        /// How many slides that has
        count: u32,
        /// The player's points as far as they are known
        score: u64,
        /// The slide
        slide: SlideView,
    },
    /// Where the player stands after a slide.
    Score {
        /// The slide's place in the quiz, counted from 0
        index: u32,
        /// How many slides that has
        count: u32,
        /// The player's points as far as they are known
        score: u64,
        /// Where that puts them, unless the game keeps scores to itself
        standing: Option<PlayerStanding>,
    },
    /// The end of the game.
    Summary {
        /// How the player did, unless the game keeps that to itself
        score: Option<PlayerStanding>,
        /// What each slide brought
        points: Vec<u64>,
        /// The quiz that was played
        config: Quiz,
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
        index: u32,
        /// How many slides that has
        count: u32,
        /// The slide
        slide: SlideView,
    },
    /// Everyone's points after a slide.
    Leaderboard {
        /// The slide's place in the quiz, counted from 0
        index: u32,
        /// How many slides that has
        count: u32,
        /// Everyone's points, best first
        current: Vec<Standing>,
        /// The same as it was before the slide
        prior: Vec<Standing>,
    },
    /// How the whole game went.
    Summary {
        /// How each slide went
        stats: Vec<SlideStats>,
        /// How many played
        player_count: u32,
        /// What each player or team earned on every slide
        results: Vec<PlayerResult>,
        /// Who was on each team
        team_mapping: Vec<Team>,
        /// The quiz that was played
        config: Quiz,
        /// How it was played, unless there is something newer than this app to that
        options: Option<Options>,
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
    Asked {
        /// What is asked
        question: String,
        /// The picture that comes with it
        media: Option<Media>,
    },
    /// The question, to be answered now.
    Open {
        /// What is asked
        asked: Asked,
        /// How many have answered. Players only hear this on coming in.
        answered_count: u32,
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
        media: Option<Media>,
    },
}

/// A question.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct Asked {
    /// What is asked
    pub question: String,
    /// The picture that comes with it
    pub media: Option<Media>,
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
    Scale { style: ScaleStyle },
    Poll,
    Pin { scored: bool },
    FreeText { mode: FreeTextMode },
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
        choices: Vec<Option<TextOrMedia>>,
        answer_mode: AnswerMode,
        given: Option<Vec<u32>>,
    },
    /// Something to type.
    TypeAnswer { given: Option<String> },
    /// Things to put in order.
    Order {
        /// As they are shown at first
        items: Vec<String>,
        axis_labels: AxisLabels,
        given: Option<Vec<String>>,
    },
    /// A number on a line.
    Slider {
        range: SliderRange,
        unit: Option<String>,
        given: Option<f64>,
    },
    /// How much something applies.
    Scale {
        points: Vec<i64>,
        labels: ScaleLabels,
        style: ScaleStyle,
        given: Option<f64>,
    },
    /// Some choices, none of them wrong.
    Poll {
        choices: Vec<TextOrMedia>,
        given: Option<u32>,
    },
    /// A spot on the picture.
    Pin { given: Option<PinPoint> },
    /// Words of the players' own.
    FreeText {
        mode: FreeTextMode,
        max_entries: u32,
        max_entry_length: u32,
        given: Option<Vec<String>>,
    },
    /// The first half of a brainstorm.
    Ideas {
        /// Everyone's so far. Only the host hears of new ones.
        ideas: Vec<String>,
        max_ideas: u32,
        max_idea_length: u32,
        given: Option<Vec<String>>,
    },
    /// The second half of a brainstorm.
    Votes {
        /// What can be voted for
        ideas: Vec<String>,
        max_votes: u32,
        given: Option<Vec<u32>>,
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
        answered_count: Option<u32>,
        given: Option<Vec<u32>>,
    },
    TypeAnswer {
        /// All that are right
        answers: Vec<String>,
        case_sensitive: bool,
        /// What was typed, and by how many
        results: Vec<TypedAnswer>,
        given: Option<String>,
    },
    Order {
        /// In the right order
        items: Vec<String>,
        /// In the order they were shown in, which their colours go by
        shown: Vec<String>,
        axis_labels: AxisLabels,
        /// How many got it right
        right_count: u32,
        /// How many got it wrong
        wrong_count: u32,
        given: Option<Vec<String>>,
    },
    Slider {
        range: SliderRange,
        unit: Option<String>,
        /// The right number
        correct: f64,
        /// How far off still counts
        tolerance: f64,
        results: SliderResults,
        given: Option<f64>,
    },
    Scale {
        points: Vec<i64>,
        labels: ScaleLabels,
        style: ScaleStyle,
        results: ScaleResults,
        given: Option<f64>,
    },
    Poll {
        choices: Vec<TextOrMedia>,
        results: PollResults,
        given: Option<u32>,
    },
    Pin {
        /// Where it should be, unless anywhere will do
        correct_area: Option<PinShape>,
        /// Only for the host
        results: Option<PinResults>,
        given: Option<PinPoint>,
    },
    FreeText {
        mode: FreeTextMode,
        /// Only for the host
        results: Option<FreeTextResults>,
        given: Option<Vec<String>>,
    },
    Brainstorm {
        results: BrainstormResults,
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
    pub content: TextOrMedia,
    /// Whether it was right
    pub correct: bool,
    /// How many picked it
    pub count: u32,
}

/// What a question can be answered with. Which of these it takes is up to the question.
///
/// This is also how an answer is kept through a restart, so it has to stay readable.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub enum Answer {
    /// One of the choices, by its place
    Pick(u32),
    /// Several of the choices or ideas, by their places
    Picks(Vec<u32>),
    /// What was typed
    Text(String),
    /// Several of those, or things in some order
    Texts(Vec<String>),
    /// On a slider or a scale
    Number(f64),
    /// On a picture
    Point(PinPoint),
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
    Refused {
        /// What is wrong with it
        reason: NameError,
    },
    /// The request got lost with the connection.
    Lost,
}

/// What there is to see while going through a quiz alone.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct PracticeView {
    /// The slide that is up, or nothing once all are done
    pub slide: Option<SlideView>,
    /// Which of them that is, counted from 0
    pub at: u32,
    /// How many there are to go through
    pub of: u32,
    /// Whether the next can come: this one was read or answered
    pub can_go_on: bool,
    /// The questions so far, without the one that is up
    pub recap: Vec<RecapEntry>,
    /// How many of those weren't quite right
    pub missed: u32,
}
