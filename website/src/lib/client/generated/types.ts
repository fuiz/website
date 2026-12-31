// Written by client/build.sh, from client/src/view.rs and what is used there.
import type { FuizOptions, IdlessFuizConfig, Media, TextOrMedia } from '$lib/types';

/**
 * What a question can be answered with. Which of these it takes is up to the question.
 */
export type Answer = { "Pick": number } | { "Picks": Array<number> } | { "Text": string } | { "Texts": Array<string> } | { "Number": number } | { "Point": PinPoint };

/**
 * Controls whether a multiple choice question accepts a single answer or multiple answers
 */
export type AnswerMode = "SingleAnswer" | "MultipleAnswers";

/**
 * A question.
 */
export type Asked = { 
/**
 * What is asked
 */
question: string, 
/**
 * The picture that comes with it
 */
media: Media | null, };

/**
 * Auto-advance as the host's controls show it.
 */
export type AutoAdvanceStatus = { 
/**
 * Whether auto-advance is on.
 */
running: boolean, 
/**
 * The advance counting down on the current screen, if any.
 */
next: NextAdvance | null, };

/**
 * What the two ends of an order stand for, such as "Smallest" and "Largest".
 */
export type AxisLabels<S> = { 
/**
 * The end where the first item goes
 */
from: S | null, 
/**
 * The other one
 */
to: S | null, };

/**
 * One idea on the board and how many votes it drew.
 */
export type BrainstormIdea = { 
/**
 * The idea as it was contributed.
 */
text: string, 
/**
 * How many votes it drew.
 */
votes: number, };

/**
 * Aggregated results for a brainstorm slide.
 */
export type BrainstormResults = { 
/**
 * The board ranked by votes, ties broken by the order ideas arrived.
 */
ideas: Array<BrainstormIdea>, 
/**
 * Number of players who cast at least one vote.
 */
voter_count: number, 
/**
 * Number of players who contributed at least one idea.
 */
contributor_count: number, };

/**
 * A choice and how it did.
 */
export type ChoiceResult = { 
/**
 * What it says
 */
content: TextOrMedia, 
/**
 * Whether it was right
 */
correct: boolean, 
/**
 * How many picked it
 */
count: number, };

/**
 * The podium to show ahead of the summary, as the quiz ended without one.
 */
export type ClosingPodium = { 
/**
 * Everyone's points, best first.
 */
standings: Array<[string, number]>, 
/**
 * The slide the quiz ended on.
 */
index: number, 
/**
 * How many it has.
 */
count: number, };

/**
 * The sorts of questions, as far as they are told apart before one is asked.
 */
export type Coming = { "kind": "MultipleChoice", answer_mode: AnswerMode, } | { "kind": "TypeAnswer" } | { "kind": "Order" } | { "kind": "Slider" } | { "kind": "Scale", style: ScaleStyle, } | { "kind": "Poll" } | { "kind": "Pin", scored: boolean, } | { "kind": "FreeText", mode: FreeTextMode, } | { "kind": "Brainstorm" };

/**
 * One collected entry and how many players said it.
 */
export type FreeTextEntry = { 
/**
 * The entry as it will be displayed.
 */
text: string, 
/**
 * How many players submitted it.
 */
count: number, };

/**
 * Which flavour of free-text collection this slide runs.
 */
export type FreeTextMode = "WordCloud" | "OpenEnded";

/**
 * Aggregated results for a free-text slide.
 */
export type FreeTextResults = { 
/**
 * Distinct entries, most frequent first.
 */
entries: Array<FreeTextEntry>, 
/**
 * Total number of entries submitted, before deduplication.
 */
total_entries: number, 
/**
 * Number of players who submitted at least one entry.
 */
total_count: number, };

/**
 * The host-facing screen a "Next" command was issued from.
 *
 * Echoed back by the client so the server can ignore a stale "Next", e.g.
 * an impatient double-click made before the new screen rendered, which would
 * otherwise advance the slide twice (the answering window getting skipped).
 * A "Next" is acted on only when its screen still matches the live game state.
 */
export type HostScreen = "Lobby" | { "Slide": SlidePosition } | { "Leaderboard": { 
/**
 * Index of the slide whose leaderboard is shown.
 */
index: number, } } | "Summary";

/**
 * What came of something. Whatever is `None` has not changed.
 */
export type HostUpdate = { 
/**
 * What to show from now on.
 */
view: HostView | null, 
/**
 * What the server calls that screen. It goes along with a "Next", so that a second press, made
 * before the new screen was there, doesn't skip that one.
 */
screen: HostScreen | null, 
/**
 * Whether that is another slide, or another part of it, than before.
 */
moved: boolean, 
/**
 * The time starts anew.
 */
timer: Timer | null, 
/**
 * The podium ahead of the summary.
 */
podium: ClosingPodium | null, 
/**
 * How the game looks.
 */
presentation: Presentation<string> | null, 
/**
 * Whether nobody else can join.
 */
locked: boolean | null, 
/**
 * Whether the game is played in teams.
 */
team_mode: boolean | null, 
/**
 * The teams are there now.
 */
teams_formed: boolean, 
/**
 * Who is on each team.
 */
rosters: Array<TeamRoster<string>> | null, 
/**
 * Whether the game moves on by itself.
 */
auto_advance: AutoAdvanceStatus | null, 
/**
 * Who answered what.
 */
responses: Responses | null, 
/**
 * Who this host is, to be told to the server on coming back.
 */
remember: string | null, 
/**
 * The code has gone to another game, which this is not the host of.
 */
not_ours: boolean, 
/**
 * Nobody has played yet, so answers kept under this code are another game's.
 */
fresh: boolean, 
/**
 * The server has nothing more to say, and the connection can go.
 */
over: boolean, };

/**
 * What the host looks at, and everyone else on the big screen.
 */
export type HostView = { "kind": "Lobby", 
/**
 * Who has joined, or once there are teams, what those are called
 */
names: Array<string>, } | { "kind": "Slide", 
/**
 * The slide's place in the quiz, counted from 0
 */
index: number, 
/**
 * How many slides that has
 */
count: number, 
/**
 * The slide
 */
slide: SlideView, } | { "kind": "Leaderboard", 
/**
 * The slide's place in the quiz, counted from 0
 */
index: number, 
/**
 * How many slides that has
 */
count: number, 
/**
 * The points now and before the slide
 */
leaderboard: LeaderboardMessage<string>, } | { "kind": "Summary", 
/**
 * How many were right on each slide, and how many could have been
 */
stats: Array<[number, number]>, 
/**
 * How many played
 */
player_count: number, 
/**
 * What each player or team earned on every slide
 */
results: Array<[string, Array<number>]>, 
/**
 * Who was on each team
 */
team_mapping: Array<[string, Array<string>]>, 
/**
 * The quiz that was played
 */
config: IdlessFuizConfig, 
/**
 * How it was played
 */
options: FuizOptions, };

/**
 * Leaderboard data structure for display
 *
 * Contains both current standings and previous round standings
 * for comparison and ranking visualization.
 */
export type LeaderboardMessage<S> = { 
/**
 * Current leaderboard standings, whole and in descending score order
 */
current: Array<[S, number]>, 
/**
 * Previous round's standings for comparison
 */
prior: Array<[S, number]>, };

/**
 * What is wrong with a name someone asked for.
 */
export type NameError = "Used" | "Assigned" | "Empty" | "Sinful" | "TooLong" | "Other";

/**
 * Why the last name asked for didn't work.
 */
export type NameProblem = { "Refused": NameError } | "Lost";

/**
 * A countdown to an automatic "Next", for [`AutoAdvanceStatus`].
 */
export type NextAdvance = { 
/**
 * The screen being advanced past. The host compares it against its own
 * screen, so a countdown never shows on a screen it doesn't belong to.
 */
screen: HostScreen, 
/**
 * Time left before the game advances.
 */
remaining: number, 
/**
 * The full length of the countdown.
 */
delay: number, };

/**
 * Net Promoter Score breakdown, present only on [`Style::Nps`] slides.
 */
export type NpsBreakdown = { 
/**
 * Ratings of 9 or 10.
 */
promoters: number, 
/**
 * Ratings of 7 or 8.
 */
passives: number, 
/**
 * Ratings of 6 or below.
 */
detractors: number, 
/**
 * `%promoters - %detractors`, in the conventional -100..100 range.
 */
score: number, };

/**
 * How everyone did. `given` is the same as in [`Task`].
 */
export type Outcome = { "kind": "MultipleChoice", choices: Array<ChoiceResult>, answer_mode: AnswerMode, 
/**
 * How many answered, for those who were there then: with several picks each, adding
 * those up doesn't tell
 */
answered_count: number | null, given: Array<number> | null, } | { "kind": "TypeAnswer", 
/**
 * All that are right
 */
answers: Array<string>, case_sensitive: boolean, 
/**
 * What was typed, and by how many
 */
results: Array<[string, number]>, given: string | null, } | { "kind": "Order", 
/**
 * In the right order
 */
items: Array<string>, 
/**
 * In the order they were shown in, which their colours go by
 */
shown: Array<string>, axis_labels: AxisLabels<string>, 
/**
 * How many got it right, and how many wrong
 */
results: [number, number], given: Array<string> | null, } | { "kind": "Slider", range: SliderRange, unit: string | null, 
/**
 * The right number
 */
correct: number, 
/**
 * How far off still counts
 */
tolerance: number, results: SliderResults, given: number | null, } | { "kind": "Scale", points: Array<number>, labels: ScaleLabels<string>, style: ScaleStyle, results: ScaleResults, given: number | null, } | { "kind": "Poll", choices: Array<TextOrMedia>, results: PollResults, given: number | null, } | { "kind": "Pin", 
/**
 * Where it should be, unless anywhere will do
 */
correct_area: PinShape | null, 
/**
 * Only for the host
 */
results: PinResults | null, given: PinPoint | null, } | { "kind": "FreeText", mode: FreeTextMode, 
/**
 * Only for the host
 */
results: FreeTextResults | null, given: Array<string> | null, } | { "kind": "Brainstorm", results: BrainstormResults, 
/**
 * The ideas this player had
 */
ideas: Array<string> | null, 
/**
 * The ideas they voted for
 */
votes: Array<string> | null, };

/**
 * Whom a player wants on their team.
 */
export type Picker = { 
/**
 * How many can be chosen
 */
max_selection: number, 
/**
 * Those chosen
 */
selected: Array<string>, 
/**
 * Who the last search may have meant
 */
suggestions: Array<string>, 
/**
 * Whether it found nobody
 */
not_found: boolean, };

/**
 * A spot on a picture. Both numbers go from 0 to 1, whatever size it is shown at.
 */
export type PinPoint = { 
/**
 * How far from the left
 */
x: number, 
/**
 * How far from the top
 */
y: number, };

/**
 * Aggregated results for a pin slide.
 */
export type PinResults = { 
/**
 * Individual pins, capped at the configured reporting limit so a very
 * large room doesn't ship a megabyte of coordinates.
 */
pins: Array<PinPoint>, 
/**
 * Number of players who pinned inside the target, or `None` for drop pins.
 */
correct_count: number | null, 
/**
 * Number of players who pinned at all.
 */
total_count: number, };

/**
 * The part of the picture that is right.
 */
export type PinShape = { "Rectangle": { x: number, y: number, width: number, height: number, } } | { "Ellipse": { center: PinPoint, radius_x: number, radius_y: number, } } | { "Polygon": { points: Array<PinPoint>, } };

/**
 * One player's answer to the current slide, for the host's response list.
 */
export type PlayerResponse<S> = { 
/**
 * The player's name.
 */
name: S, 
/**
 * What they answered, phrased by the slide that asked.
 */
answer: string, 
/**
 * In a brainstorm, `answer` holds the votes, or the ideas of someone who
 * didn't vote. This has both, each under its own name.
 */
brainstorm?: TakenPart, };

/**
 * What came of something. Whatever is `None` has not changed.
 */
export type PlayerUpdate = { 
/**
 * What to show from now on.
 */
view: PlayerView | null, 
/**
 * How the game looks.
 */
presentation: Presentation<string> | null, 
/**
 * The player's name.
 */
name: string | null, 
/**
 * The name of their team.
 */
team: string | null, 
/**
 * Everyone else on it.
 */
teammates: Array<string> | null, 
/**
 * Whether the answers may be read on phones before the results.
 */
show_answers: boolean | null, 
/**
 * Every slide to look back at.
 */
recap: Array<RecapEntry> | null, 
/**
 * Whether the summary waits for the podium.
 */
podium: Podium | null, 
/**
 * What to send to the server, now.
 */
send: string | null, 
/**
 * Who this player is, to be told to the server on coming back.
 */
remember: string | null, 
/**
 * The answer to keep, to be given to [`Player::new`] after a restart.
 */
keep_answer: string | null, 
/**
 * The one that was kept has no more use.
 */
forget_answer: boolean, 
/**
 * How many milliseconds until the server has something new to say, if it is known.
 */
due: number | null, 
/**
 * This is a game that goes on, so results kept under its code are another one's.
 */
joined: boolean, 
/**
 * The server has nothing more to say, and the connection can go.
 */
over: boolean, };

/**
 * What a player looks at.
 */
export type PlayerView = { "kind": "Error", 
/**
 * Why not
 */
problem: Problem, } | { "kind": "NameChoose", 
/**
 * Whether one was asked for, and the server hasn't said anything yet
 */
sending: boolean, 
/**
 * What was wrong with the last one
 */
error: NameProblem | null, } | { "kind": "Waiting", 
/**
 * How many there were on coming in
 */
player_count: number, } | { "kind": "TeammatePicker" } & Picker | { "kind": "FindTeam", 
/**
 * What the team is called
 */
team: string, } | { "kind": "Slide", 
/**
 * The slide's place in the quiz, counted from 0
 */
index: number, 
/**
 * How many slides that has
 */
count: number, 
/**
 * The player's points as far as they are known
 */
score: number, 
/**
 * The slide
 */
slide: SlideView, } | { "kind": "Score", 
/**
 * The slide's place in the quiz, counted from 0
 */
index: number, 
/**
 * How many slides that has
 */
count: number, 
/**
 * The player's points as far as they are known
 */
score: number, 
/**
 * Where that puts them, unless the game keeps scores to itself
 */
standing: ScoreMessage | null, } | { "kind": "Summary", 
/**
 * How the player did, unless the game keeps that to itself
 */
score: ScoreMessage | null, 
/**
 * What each slide brought
 */
points: Array<number>, 
/**
 * The quiz that was played
 */
config: IdlessFuizConfig, };

/**
 * Whether the results have to wait for the podium on the host's screen.
 */
export type Podium = "Starts" | "MayBeOn" | "None";

/**
 * Aggregated results for a poll slide.
 */
export type PollResults = { 
/**
 * One count per option, aligned with the configured order.
 */
counts: Array<number>, 
/**
 * Number of players who voted.
 */
total_count: number, };

/**
 * How a game looks, as far as the host chose it.
 */
export type Presentation<S> = { 
/**
 * The set of symbols that stand for the answers
 */
symbols: S | null, };

/**
 * Why there is no game to show.
 */
export type Problem = "Kicked" | "Ended" | "Full" | "Locked" | "Connection" | "Other";

/**
 * One of the choices of a slide the player looks back at.
 */
export type RecapChoice = { 
/**
 * What it says
 */
content: TextOrMedia, 
/**
 * Whether it was right
 */
correct: boolean, };

/**
 * A slide the player can look back at.
 */
export type RecapEntry = { 
/**
 * What there was to pick from, where that was some choices
 */
choices: Array<RecapChoice> | null, 
/**
 * Which colour and symbol the items of an order had, in the right order
 */
symbols: Array<number> | null, 
/**
 * The slide's position in the quiz.
 */
index: number, 
/**
 * The question's number as players count them, from 1.
 */
number: number, 
/**
 * What was asked.
 */
question: string, 
/**
 * What the player answered, absent when they did not.
 */
answer: string | null, 
/**
 * The teammate who gave that answer, absent when it is the player's own.
 */
answered_by?: string, 
/**
 * The right answer, absent when the slide has none to name.
 */
correct_answer: string | null, 
/**
 * Why that is right, absent when the host wrote nothing.
 */
explanation?: string, 
/**
 * Whether the slide has a right answer, so a player who skipped a poll
 * is not counted as missing a question.
 */
graded: boolean, 
/**
 * How the player's answer fared.
 */
verdict: Verdict, 
/**
 * Points earned on the slide, absent when the game hides scores. In a team
 * game these are the team's.
 */
points: number | null, };

/**
 * Who answered what on a slide.
 */
export type Responses = { 
/**
 * The slide, unless the game has moved on since they were asked for.
 */
index: number | null, 
/**
 * Everyone's answers.
 */
list: Array<PlayerResponse<string>>, };

/**
 * What is written under the ends of a scale, and its middle.
 */
export type ScaleLabels<S> = { 
/**
 * Under the lowest point, e.g. "Strongly disagree"
 */
low: S | null, 
/**
 * Under the middle one, e.g. "Neutral"
 */
mid: S | null, 
/**
 * Under the highest one, e.g. "Strongly agree"
 */
high: S | null, };

/**
 * Aggregated results for a scale slide.
 */
export type ScaleResults = { 
/**
 * One count per selectable point, ascending and aligned with the scale.
 */
counts: Array<number>, 
/**
 * Mean rating, or `None` when nobody answered.
 */
average: number | null, 
/**
 * Number of players who answered.
 */
total_count: number, 
/**
 * NPS breakdown, present only for [`Style::Nps`].
 */
nps: NpsBreakdown | null, };

/**
 * Which flavour of scale this slide presents.
 */
export type ScaleStyle = "Agreement" | "Nps";

/**
 * Score information for a player or team
 *
 * Contains the player's current score and their position in the leaderboard.
 * This information is sent to players so they can see their performance.
 */
export type ScoreMessage = { 
/**
 * Total points earned by the player or team
 */
points: number, 
/**
 * Current position in the leaderboard, counted from 0 and shared by
 * everyone on the same score
 */
position: number, 
/**
 * Points separating them from the next score up. Absent for the leaders.
 */
behind?: number, 
/**
 * The position of whoever has that next score up, which a tie can put
 * more than one above theirs. Absent for the leaders.
 */
next_position?: number, 
/**
 * Whether someone else is on the same score
 */
tied?: boolean, };

/**
 * Which part of which slide is up.
 */
export type SlidePosition = { "MultipleChoice": { 
/**
 * The slide's place in the quiz.
 */
index: number, 
/**
 * The part it is at.
 */
phase: string, } } | { "TypeAnswer": { 
/**
 * The slide's place in the quiz.
 */
index: number, 
/**
 * The part it is at.
 */
phase: string, } } | { "Order": { 
/**
 * The slide's place in the quiz.
 */
index: number, 
/**
 * The part it is at.
 */
phase: string, } } | { "Slider": { 
/**
 * The slide's place in the quiz.
 */
index: number, 
/**
 * The part it is at.
 */
phase: string, } } | { "Scale": { 
/**
 * The slide's place in the quiz.
 */
index: number, 
/**
 * The part it is at.
 */
phase: string, } } | { "Poll": { 
/**
 * The slide's place in the quiz.
 */
index: number, 
/**
 * The part it is at.
 */
phase: string, } } | { "Pin": { 
/**
 * The slide's place in the quiz.
 */
index: number, 
/**
 * The part it is at.
 */
phase: string, } } | { "FreeText": { 
/**
 * The slide's place in the quiz.
 */
index: number, 
/**
 * The part it is at.
 */
phase: string, } } | { "Brainstorm": { 
/**
 * The slide's place in the quiz.
 */
index: number, 
/**
 * The part it is at.
 */
phase: string, } } | { "InfoSlide": { 
/**
 * The slide's place in the quiz.
 */
index: number, 
/**
 * The part it is at.
 */
phase: string, } };

/**
 * A slide, by how far it has got.
 */
export type SlideView = { "phase": "Announced", 
/**
 * The most it can bring
 */
points_awarded: number, 
/**
 * What sort it is
 */
coming: Coming, } | { "phase": "Asked" } & Asked | { "phase": "Open", 
/**
 * What is asked
 */
asked: Asked, 
/**
 * How many have answered. Players only hear this on coming in.
 */
answered_count: number, 
/**
 * What to answer it with
 */
task: Task, } | { "phase": "Results", 
/**
 * What was asked
 */
asked: Asked, 
/**
 * How everyone did
 */
outcome: Outcome, 
/**
 * Why the right answer is right
 */
explanation: string | null, } | { "phase": "Info", 
/**
 * What it is called
 */
title: string, 
/**
 * What it says
 */
body: string | null, 
/**
 * The picture that comes with it
 */
media: Media | null, };

/**
 * The numbers a slider can be put on.
 */
export type SliderRange = { 
/**
 * The lowest one
 */
min: number, 
/**
 * The highest one, unless the steps skip it
 */
max: number, 
/**
 * How far they are apart
 */
step: number, };

/**
 * Aggregated results for a slider slide.
 */
export type SliderResults = { 
/**
 * One entry per distinct submitted value, ascending.
 */
distribution: Array<SliderValueCount>, 
/**
 * Mean of all submitted values, or `None` when nobody answered.
 */
average: number | null, 
/**
 * Number of players whose value fell within `tolerance`.
 */
correct_count: number, 
/**
 * Number of players who answered at all.
 */
total_count: number, };

/**
 * How many players landed on a given slider value.
 */
export type SliderValueCount = { 
/**
 * The value players landed on.
 */
value: number, 
/**
 * How many players chose it.
 */
count: number, };

/**
 * What one player did in a brainstorm, for the host's list of answers.
 */
export type TakenPart = { 
/**
 * The ideas they gave.
 */
ideas: Array<string>, 
/**
 * The ideas they voted for.
 */
votes: Array<string>, };

/**
 * What a question is answered with. In each, `given` is what this player has answered so far,
 * which on the host's screen is nothing.
 */
export type Task = { "kind": "MultipleChoice", 
/**
 * One is `None` where the game keeps it off phones
 */
choices: Array<TextOrMedia | null>, answer_mode: AnswerMode, given: Array<number> | null, } | { "kind": "TypeAnswer", given: string | null, } | { "kind": "Order", 
/**
 * As they are shown at first
 */
items: Array<string>, axis_labels: AxisLabels<string>, given: Array<string> | null, } | { "kind": "Slider", range: SliderRange, unit: string | null, given: number | null, } | { "kind": "Scale", points: Array<number>, labels: ScaleLabels<string>, style: ScaleStyle, given: number | null, } | { "kind": "Poll", choices: Array<TextOrMedia>, given: number | null, } | { "kind": "Pin", given: PinPoint | null, } | { "kind": "FreeText", mode: FreeTextMode, max_entries: number, max_entry_length: number, given: Array<string> | null, } | { "kind": "Ideas", 
/**
 * Everyone's so far. Only the host hears of new ones.
 */
ideas: Array<string>, max_ideas: number, max_idea_length: number, given: Array<string> | null, } | { "kind": "Votes", 
/**
 * What can be voted for
 */
ideas: Array<string>, max_votes: number, given: Array<number> | null, };

/**
 * One member of a team, for [`TeamRoster`].
 */
export type TeamMember<S> = { 
/**
 * The player's name.
 */
name: S, 
/**
 * Whether they currently hold a socket. A member who drops stays on the
 * roster, so the host sees a team playing short rather than a team that
 * silently shrank.
 */
connected: boolean, };

/**
 * One team's membership, for the host's roster view.
 */
export type TeamRoster<S> = { 
/**
 * The team's name.
 */
name: S, 
/**
 * Its members, in the order they take turns.
 */
members: Array<TeamMember<S>>, };

/**
 * How long a part of a slide lasts.
 */
export type Timer = { 
/**
 * In milliseconds, or `None` when that is up to the host
 */
lasts: number | null, };

/**
 * How one answer fared.
 */
export type Verdict = "Correct" | "Partial" | "Incorrect" | "Unanswered" | "Recorded";
