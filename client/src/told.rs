//! What an app gets to see of the numbers and names in messages, as types of its own.
//!
//! Messages are made for the way there: they borrow text, pair things up without saying what each
//! is, and count in whatever the server counts in. These are the same, plain enough for any
//! language. What is plain in a message already, like a verdict, is passed on as it is.

use fuiz_protocol::{
    HostScreen,
    game::{self, LeaderboardMessage},
    slides::{
        brainstorm::{self, TakenPart},
        free_text,
        pin::{self, Point},
        poll, scale, slider,
    },
};
use fuiz_quiz::Verdict;
use serde::Serialize;

/// Counts come as large as the server's computer can count, and no game gets there.
fn counts(from: Vec<usize>) -> Vec<u32> {
    from.into_iter().map(|count| count as u32).collect()
}

/// What was typed, and by how many.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct TypedAnswer {
    /// What it says
    pub text: String,
    /// How many typed it
    pub count: u32,
}

impl From<(String, usize)> for TypedAnswer {
    fn from((text, count): (String, usize)) -> Self {
        Self {
            text,
            count: count as u32,
        }
    }
}

/// How everyone answered on a slider.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct SliderResults {
    /// Each number that was given, in ascending order
    pub distribution: Vec<SliderValueCount>,
    /// What they come to on average, if there are any
    pub average: Option<f64>,
    /// How many were close enough
    pub correct_count: u32,
    /// How many there are
    pub total_count: u32,
}

/// A number on a slider, and how many gave it.
#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct SliderValueCount {
    /// The number
    pub value: f64,
    /// How many gave it
    pub count: u32,
}

impl From<slider::Results> for SliderResults {
    fn from(from: slider::Results) -> Self {
        let bar = |bar: slider::ValueCount| SliderValueCount {
            value: bar.value,
            count: bar.count as u32,
        };
        Self {
            distribution: from.distribution.into_iter().map(bar).collect(),
            average: from.average,
            correct_count: from.correct_count as u32,
            total_count: from.total_count as u32,
        }
    }
}

/// How everyone answered on a scale.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct ScaleResults {
    /// How many chose each point, in the order of those
    pub counts: Vec<u32>,
    /// What they come to on average, if there are any
    pub average: Option<f64>,
    /// How many answered
    pub total_count: u32,
    /// The Net Promoter Score, where that is what was asked for
    pub nps: Option<NpsBreakdown>,
}

/// A Net Promoter Score, and where it comes from.
#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct NpsBreakdown {
    /// How many gave a 9 or a 10
    pub promoters: u32,
    /// How many gave a 7 or an 8
    pub passives: u32,
    /// How many gave less
    pub detractors: u32,
    /// The score, from -100 to 100
    pub score: f64,
}

impl From<scale::Results> for ScaleResults {
    fn from(from: scale::Results) -> Self {
        Self {
            counts: counts(from.counts),
            average: from.average,
            total_count: from.total_count as u32,
            nps: from.nps.map(|nps| NpsBreakdown {
                promoters: nps.promoters as u32,
                passives: nps.passives as u32,
                detractors: nps.detractors as u32,
                score: nps.score,
            }),
        }
    }
}

/// How everyone voted in a poll.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct PollResults {
    /// How many voted for each choice, in the order of those
    pub counts: Vec<u32>,
    /// How many voted
    pub total_count: u32,
}

impl From<poll::Results> for PollResults {
    fn from(from: poll::Results) -> Self {
        Self {
            counts: counts(from.counts),
            total_count: from.total_count as u32,
        }
    }
}

/// Where everyone put their pin.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct PinResults {
    /// The pins. In a very large room, not all of them
    pub pins: Vec<Point>,
    /// How many are in the right place, unless anywhere will do
    pub correct_count: Option<u32>,
    /// How many there are
    pub total_count: u32,
}

impl From<pin::Results> for PinResults {
    fn from(from: pin::Results) -> Self {
        Self {
            pins: from.pins,
            correct_count: from.correct_count.map(|count| count as u32),
            total_count: from.total_count as u32,
        }
    }
}

/// What everyone wrote.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct FreeTextResults {
    /// What was written, most frequent first. In a very large room, not all of it
    pub entries: Vec<FreeTextEntry>,
    /// How many entries there are, each counted as often as it was written
    pub total_entries: u32,
    /// How many wrote something
    pub total_count: u32,
}

/// Something that was written, and how often.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct FreeTextEntry {
    /// What it says
    pub text: String,
    /// How often it was written
    pub count: u32,
}

impl From<free_text::Results> for FreeTextResults {
    fn from(from: free_text::Results) -> Self {
        let entry = |entry: free_text::EntryCount| FreeTextEntry {
            text: entry.text,
            count: entry.count as u32,
        };
        Self {
            entries: from.entries.into_iter().map(entry).collect(),
            total_entries: from.total_entries as u32,
            total_count: from.total_count as u32,
        }
    }
}

/// What came of a brainstorm.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct BrainstormResults {
    /// The ideas, those with the most votes first
    pub ideas: Vec<BrainstormIdea>,
    /// How many voted
    pub voter_count: u32,
    /// How many had an idea
    pub contributor_count: u32,
}

/// An idea and its votes.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct BrainstormIdea {
    /// What it says
    pub text: String,
    /// How many voted for it
    pub votes: u32,
}

impl From<brainstorm::Results> for BrainstormResults {
    fn from(from: brainstorm::Results) -> Self {
        let idea = |idea: brainstorm::IdeaResult| BrainstormIdea {
            text: idea.text,
            votes: idea.votes as u32,
        };
        Self {
            ideas: from.ideas.into_iter().map(idea).collect(),
            voter_count: from.voter_count as u32,
            contributor_count: from.contributor_count as u32,
        }
    }
}

/// A player or team and their points.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct Standing {
    /// What they are called
    pub name: String,
    /// What they have earned
    pub points: u64,
}

/// Everyone's points after a slide and before it, as a message has them.
pub(crate) fn standings(from: LeaderboardMessage<String>) -> (Vec<Standing>, Vec<Standing>) {
    let list = |list: Vec<(String, u64)>| {
        let standing = |(name, points)| Standing { name, points };
        list.into_iter().map(standing).collect()
    };
    (list(from.current), list(from.prior))
}

/// Where a player stands among the others.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct PlayerStanding {
    /// What they, or their team, have earned
    pub points: u64,
    /// Their place, counted from 0 and shared by everyone with as many points
    pub position: u32,
    /// How many points they are behind the next score up, unless they lead
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub behind: Option<u64>,
    /// The place of whoever has that score, which can be more than one further up
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub next_position: Option<u32>,
    /// Whether someone else has as many points
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    #[cfg_attr(feature = "ts", ts(optional, as = "Option<bool>"))]
    pub tied: bool,
}

impl From<game::ScoreMessage> for PlayerStanding {
    fn from(from: game::ScoreMessage) -> Self {
        Self {
            points: from.points,
            position: from.position as u32,
            behind: from.behind,
            next_position: from.next_position.map(|position| position as u32),
            tied: from.tied,
        }
    }
}

/// How a slide went over all.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct SlideStats {
    /// How many were right
    pub right: u32,
    /// How many were not, which those who gave no answer are among
    pub missed: u32,
}

impl From<(usize, usize)> for SlideStats {
    fn from((right, missed): (usize, usize)) -> Self {
        Self {
            right: right as u32,
            missed: missed as u32,
        }
    }
}

/// What a player or team earned in a game.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct PlayerResult {
    /// What they are called
    pub name: String,
    /// The points each slide brought them
    pub points: Vec<u64>,
}

impl From<(String, Vec<u64>)> for PlayerResult {
    fn from((name, points): (String, Vec<u64>)) -> Self {
        Self { name, points }
    }
}

/// A team and who was on it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct Team {
    /// What it is called
    pub name: String,
    /// What its members are called
    pub members: Vec<String>,
}

impl From<(String, Vec<String>)> for Team {
    fn from((name, members): (String, Vec<String>)) -> Self {
        Self { name, members }
    }
}

/// A team under way.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct TeamRoster {
    /// What it is called. Empty in a game without teams, where everyone is in one group
    pub name: String,
    /// Its members, in the order they take turns
    pub members: Vec<TeamMember>,
}

/// Someone on a team.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct TeamMember {
    /// What they are called
    pub name: String,
    /// Whether they are there right now. Whoever drops out stays on the team
    pub connected: bool,
}

impl From<game::TeamRoster<String>> for TeamRoster {
    fn from(from: game::TeamRoster<String>) -> Self {
        let member = |member: game::TeamMember<String>| TeamMember {
            name: member.name,
            connected: member.connected,
        };
        Self {
            name: from.name,
            members: from.members.into_iter().map(member).collect(),
        }
    }
}

/// What a player answered.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct PlayerResponse {
    /// What they are called
    pub name: String,
    /// Their answer in words
    pub answer: String,
    /// In a brainstorm, their ideas and their votes, of which `answer` has only one or the other
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub brainstorm: Option<TakenPart>,
}

impl From<game::PlayerResponse<String>> for PlayerResponse {
    fn from(from: game::PlayerResponse<String>) -> Self {
        Self {
            name: from.name,
            answer: from.answer,
            brainstorm: from.brainstorm,
        }
    }
}

/// Whether the game moves on by itself.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct AutoAdvanceStatus {
    /// Whether it does
    pub running: bool,
    /// When it does so next, if that is known
    pub next: Option<NextAdvance>,
}

/// When the game moves on by itself.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct NextAdvance {
    /// The screen it moves on from. This may be told before that one is up, so it has to be the
    /// same as the last [`HostUpdate::screen`](crate::HostUpdate::screen) to be about it
    pub screen: String,
    /// How many milliseconds are left
    pub remaining: u64,
    /// How many there were at first
    pub delay: u64,
}

impl From<game::AutoAdvanceStatus> for AutoAdvanceStatus {
    fn from(from: game::AutoAdvanceStatus) -> Self {
        Self {
            running: from.running,
            next: from.next.map(|next| NextAdvance {
                screen: name_of(next.screen),
                remaining: next.remaining.as_millis() as u64,
                delay: next.delay.as_millis() as u64,
            }),
        }
    }
}

/// Names a screen, which is all that is needed to tell it from another.
pub(crate) fn name_of(screen: HostScreen) -> String {
    match screen {
        HostScreen::Lobby => "Lobby".into(),
        HostScreen::Slide(position) => format!("{position:?}"),
        HostScreen::Leaderboard { index } => format!("Leaderboard {index}"),
        HostScreen::Summary => "Summary".into(),
    }
}

/// A slide the player can look back at.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct RecapEntry {
    /// The slide's place in the quiz, counted from 0
    pub index: u32,
    /// Which question it was, as players count them, from 1
    pub number: u32,
    /// What was asked
    pub question: String,
    /// What the player answered, if they did
    pub answer: Option<String>,
    /// The teammate who gave that answer, if it wasn't this player
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub answered_by: Option<String>,
    /// The right answer, if there is one that words can say
    pub correct_answer: Option<String>,
    /// Why that is right, if the host wrote it down
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub explanation: Option<String>,
    /// Whether there is anything to be right about, so that a poll left out is no question missed
    pub graded: bool,
    /// How the answer did
    pub verdict: Verdict,
    /// What it brought the player or their team, unless the game keeps scores to itself
    pub points: Option<u64>,
    /// What there was to pick from, where that was some choices
    pub choices: Option<Vec<RecapChoice>>,
    /// Which colour and symbol the items of an order had, in the right order
    pub symbols: Option<Vec<u32>>,
}

/// One of the choices of a slide the player looks back at.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct RecapChoice {
    /// What it says
    pub content: fuiz_quiz::TextOrMedia,
    /// Whether it was right
    pub correct: bool,
}

impl From<game::RecapChoice<String>> for RecapChoice {
    fn from(from: game::RecapChoice<String>) -> Self {
        Self {
            content: from.content.into(),
            correct: from.correct,
        }
    }
}

impl From<game::RecapEntry<String>> for RecapEntry {
    fn from(from: game::RecapEntry<String>) -> Self {
        Self {
            index: from.index as u32,
            number: from.number as u32,
            question: from.question,
            answer: from.answer,
            answered_by: from.answered_by,
            correct_answer: from.correct_answer,
            explanation: from.explanation,
            graded: from.graded,
            verdict: from.verdict,
            points: from.points,
            choices: from
                .choices
                .map(|choices| choices.into_iter().map(RecapChoice::from).collect()),
            symbols: from
                .symbols
                .map(|symbols| symbols.into_iter().map(|symbol| symbol as u32).collect()),
        }
    }
}
