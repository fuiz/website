import { formatPercent } from '$lib/percent';
import type { ReportBody } from '$lib/storage';
import { plainText } from '$lib/text/markup';
import { toSorted } from '$lib/util';

export type PlayerRow = {
	name: string;
	scores: number[];
	total: number;
	correctCount: number;
	/** How each question went, for telling a wrong answer from none. */
	outcomes: ('correct' | 'wrong' | 'unanswered')[];
};

export type QuestionRow = {
	index: number;
	title: string;
	correct: number;
	wrong: number;
	unanswered: number;
	/** Share of players who got it right, 0-1. */
	accuracy: number;
	/** Whether there was anything to get right. */
	scored: boolean;
};

/**
 * There is no per-player correctness flag on the wire; a player's score for a question is
 * all we get, and points are only awarded for a correct answer. So a positive score means
 * correct, and zero covers both wrong and unanswered (which the aggregate stats separate).
 */
export function isCorrect(score: number): boolean {
	return score > 0;
}

/**
 * Whether a question contributes to the scoreboard at all.
 *
 * Opinion slides (free text, polls, unscored pins) award nothing, so every
 * player's score on them is `0`. Printing that `0` in a results sheet reads as
 * "got it wrong" when the truth is "there was nothing to get right", so the
 * exports blank those cells and leave them out of the correct-answer tally.
 *
 * A report that carries no `pointsAwarded` states nothing either way, so it
 * counts as scored: the reading that leaves every cell of its sheet filled.
 */
export function isScored(question: ReportBody['questions'][number]): boolean {
	return question.pointsAwarded === undefined || question.pointsAwarded > 0;
}

/** How many questions could actually earn points, the honest denominator. */
export function scoredQuestionCount(report: ReportBody): number {
	return report.questions.filter(isScored).length;
}

/** Whether a report carries a response log worth exporting. */
export function hasResponses(report: ReportBody): boolean {
	return (report.responses?.length ?? 0) > 0;
}

export function playerRows(report: ReportBody): PlayerRow[] {
	const answers = new Map(report.responses);
	const skipped = report.questions.map((_, index) => outcome(report, index).unanswered > 0);
	const rows = report.results.map(([name, scores]) => ({
		name,
		scores,
		total: scores.reduce((sum, score) => sum + score, 0),
		correctCount: scores.filter(isCorrect).length,
		outcomes: skipped.map((anyone, index) => {
			if (isCorrect(scores.at(index) ?? 0)) return 'correct';
			return anyone && !answers.get(name)?.at(index) ? 'unanswered' : 'wrong';
		})
	}));
	return toSorted(rows, (a, b) => b.total - a.total);
}

/**
 * How a question went. The game counts everyone without points as wrong, whether they answered
 * or not, but who left it empty is in the response log, unless that says nothing about this
 * question. In a team game it can't be told, as the counts are of teams there.
 */
function outcome(
	report: ReportBody,
	index: number
): { correct: number; wrong: number; unanswered: number } {
	const { correct, wrong } = report.questions[index];
	const uncounted = Math.max(0, report.playerCount - correct - wrong);
	const answers = (report.responses ?? []).map(([, given]) => given.at(index) ?? '');
	const empty = answers.filter((answer) => answer === '').length;
	if (uncounted > 0 || report.teams || empty === answers.length) {
		return { correct, wrong, unanswered: uncounted };
	}
	const skipped = Math.min(wrong, empty);
	return { correct, wrong: wrong - skipped, unanswered: skipped };
}

export function questionRows(report: ReportBody): QuestionRow[] {
	return report.questions.map((question, index) => ({
		index,
		title: question.title,
		...outcome(report, index),
		accuracy: report.playerCount > 0 ? question.correct / report.playerCount : 0,
		scored: isScored(question)
	}));
}

/** How many people played. In a team game, `playerCount` is how many teams did. */
export function headcount(report: ReportBody): number {
	if (!report.teams) return report.playerCount;
	return new Set(report.teams.flatMap(([, members]) => members)).size;
}

/** Best score anyone achieved on each question, used to normalise the heatmap shading. */
export function questionMaxima(report: ReportBody): number[] {
	return report.questions.map((_, index) =>
		report.results.reduce((max, [, scores]) => Math.max(max, scores.at(index) ?? 0), 0)
	);
}

/** 0 for no points, then 1-3 by how close the score was to the best on that question. */
export function scoreLevel(score: number, max: number): 0 | 1 | 2 | 3 {
	if (!isCorrect(score)) return 0;
	if (max <= 0) return 3;
	const ratio = score / max;
	if (ratio >= 0.8) return 3;
	if (ratio >= 0.5) return 2;
	return 1;
}

/** Every scored answer of the game added up: opinion slides had nothing to get right. */
export function outcomeTotals(report: ReportBody): {
	correct: number;
	wrong: number;
	unanswered: number;
} {
	const scored = questionRows(report).filter((row) => row.scored);
	const sum = (of: 'correct' | 'wrong' | 'unanswered') =>
		scored.reduce((total, row) => total + row[of], 0);
	return { correct: sum('correct'), wrong: sum('wrong'), unanswered: sum('unanswered') };
}

/** Share of scored answers that were right, or undefined when nothing was scored. */
export function overallAccuracy(report: ReportBody): number | undefined {
	const answerable = scoredQuestionCount(report) * report.playerCount;
	return answerable > 0 ? outcomeTotals(report).correct / answerable : undefined;
}

/** An accuracy as the reports print it, with a dash where there was none to measure. */
export function formatAccuracy(accuracy: number | undefined): string {
	if (accuracy === undefined) return '—';
	const rounded = Math.round(accuracy * 100);
	// All or nothing is only said when it was
	if (rounded === 100 && accuracy < 1) return formatPercent(0.99);
	if (rounded === 0 && accuracy > 0) return formatPercent(0.01);
	return formatPercent(accuracy);
}

export function averageScore(report: ReportBody): number {
	if (report.results.length === 0) return 0;
	const total = report.results.reduce(
		(sum, [, scores]) => sum + scores.reduce((a, b) => a + b, 0),
		0
	);
	return Math.round(total / report.results.length);
}

/** The question the most players got wrong, or undefined when there's nothing to rank. */
export function hardestQuestion(report: ReportBody): QuestionRow | undefined {
	// one everybody got right is not hard, however the rest went
	const rows = questionRows(report).filter((row) => row.scored && row.accuracy < 1);
	if (rows.length === 0) return undefined;
	return toSorted(rows, (a, b) => a.accuracy - b.accuracy)[0];
}

/** How a sheet is written: what separates its columns, and what the ones we add are called. */
export type ReportSheet = {
	separator: ',' | ';';
	name: string;
	team: string;
	players: string;
	total: string;
	correct: string;
};

const plainSheet: ReportSheet = {
	separator: ',',
	name: 'Name',
	team: 'Team',
	players: 'Players',
	total: 'Total',
	correct: 'Correct'
};

/**
 * Spreadsheets run a cell that starts like a formula, and players choose their own names and
 * answers. An apostrophe in front keeps it text. An amount like `-5 °C` can't do anything,
 * so it stays as it is. The wide signs are what a Japanese keyboard writes.
 */
function asText(value: string): string {
	if (!/^\s*[=+\-@＝＋－＠\t\r]/.test(value)) return value;
	return /^[+-]?\d[\d.,]*\s*[\p{L}°%]*$/u.test(value) ? value : `'${value}`;
}

/**
 * What a spreadsheet would show as something else: `1/2` as a day in January, `007` as `7`, and
 * a long number rounded. Where decimals take a comma, `1.5` is a day in May.
 */
const MISREAD = {
	',': /^(\d+([/:-]\d+)+|\d+(\.\d+){2,}|0\d+|\d{16,}|\d+(\.\d+)?[eE][+-]?\d+)$/,
	';': /^(\d+([./:-]\d+)+|0\d+|\d{16,}|\d+(,\d+)?[eE][+-]?\d+)$/
};

function escapeCsvField(value: string, separator: ReportSheet['separator']): string {
	// Only the digits and signs above can get here, so there is nothing in it to run. A date in
	// words, `july 4`, is still that date when a spreadsheet writes it its own way.
	if (MISREAD[separator].test(value)) return `"=""${value}"""`;
	const text = asText(value);
	return /[",;\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function toCsv(rows: string[][], separator: ReportSheet['separator']): string {
	return rows
		.map((row) => row.map((field) => escapeCsvField(field, separator)).join(separator))
		.join('\n');
}

/** The `1. ...`, `2. ...` column headings both exports share, so the two line up. */
function questionHeader(report: ReportBody): string[] {
	return report.questions.map((q, index) => `${index + 1}. ${plainText(q.title)}`);
}

/**
 * The gradebook: what each player scored, ranked.
 *
 * Every field is escaped, because a player called `Smith, John` would otherwise shift every
 * column after it. Unscored questions keep their column, because dropping it would renumber
 * the rest and break the match with the response log, but leave the cell empty rather than
 * claim a zero. How many questions there were to get right is in the heading, because Excel
 * takes a cell saying `3/4` for a date. In a team game a row is a team, with who was in it.
 */
export function reportToCsv(report: ReportBody, sheet: ReportSheet = plainSheet): string {
	const members = report.teams && new Map(report.teams);
	const header = [
		...(members ? [sheet.team, sheet.players] : [sheet.name]),
		...questionHeader(report),
		sheet.total,
		`${sheet.correct} (/${scoredQuestionCount(report)})`
	];
	const rows = playerRows(report).map((row) => [
		row.name,
		...(members ? [members.get(row.name)?.join(', ') ?? ''] : []),
		...report.questions.map((question, index) =>
			isScored(question) ? String(row.scores.at(index) ?? 0) : ''
		),
		String(row.total),
		String(row.correctCount)
	]);
	return toCsv([header, ...rows], sheet.separator);
}

/** Which team each player was on, for a team game's response log. */
function teamByPlayer(report: ReportBody): Map<string, string> {
	const lookup = new Map<string, string>();
	for (const [team, members] of report.teams ?? []) {
		for (const member of members) lookup.set(member, team);
	}
	return lookup;
}

/**
 * The response log: what each player actually said, one row per player.
 *
 * Sorted by name rather than by score, because this sheet is for looking someone up,
 * and half its questions have no score to rank by. Team games get a `Team`
 * column, since answers are recorded per player while the scoreboard is per
 * team, and without it there is nothing tying the two exports together.
 */
export function responsesToCsv(report: ReportBody, sheet: ReportSheet = plainSheet): string {
	const teams = teamByPlayer(report);
	const header = [sheet.name, ...(teams.size > 0 ? [sheet.team] : []), ...questionHeader(report)];
	// "Player 2" comes before "Player 10"
	const { compare } = new Intl.Collator(undefined, { numeric: true });
	const rows = toSorted(report.responses ?? [], ([a], [b]) => compare(a, b)).map(
		([name, answers]) => [
			name,
			...(teams.size > 0 ? [teams.get(name) ?? ''] : []),
			...report.questions.map((_, index) => answers.at(index) ?? '')
		]
	);
	return toCsv([header, ...rows], sheet.separator);
}

/**
 * Turns the host's per-slide answer lists into one row per player.
 *
 * Keyed by name because that is all the host is handed: the watcher ids the
 * server joins on never leave it. `players` seeds the roster so someone who sat
 * a question out still gets a row with a gap in it, and anyone who answered and
 * then left is added back: their answers are on file even though the final
 * scores forgot them.
 *
 * Returns nothing at all when no answer was ever captured, so a game whose host
 * skipped every results screen doesn't offer an export of blank rows.
 */
export function pivotResponses(
	slideCount: number,
	perSlide: Record<number, { name: string; answer: string }[]>,
	players: string[]
): [string, string[]][] {
	const rows = new Map<string, string[]>();
	const row = (name: string) => {
		const existing = rows.get(name);
		if (existing) return existing;
		const created = Array.from({ length: slideCount }, () => '');
		rows.set(name, created);
		return created;
	};

	for (const player of players) row(player);

	let captured = false;
	for (const [index, responses] of Object.entries(perSlide)) {
		const slide = Number(index);
		if (slide < 0 || slide >= slideCount) continue;
		for (const { name, answer } of responses) {
			row(name)[slide] = answer;
			captured ||= answer !== '';
		}
	}

	return captured ? [...rows] : [];
}
