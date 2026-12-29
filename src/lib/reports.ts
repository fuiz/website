import type { ReportBody } from '$lib/storage';
import { toSorted } from '$lib/util';

export type PlayerRow = {
	name: string;
	scores: number[];
	total: number;
	correctCount: number;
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
	const rows = report.results.map(([name, scores]) => ({
		name,
		scores,
		total: scores.reduce((sum, score) => sum + score, 0),
		correctCount: scores.filter(isCorrect).length
	}));
	return toSorted(rows, (a, b) => b.total - a.total);
}

export function questionRows(report: ReportBody): QuestionRow[] {
	return report.questions.map((question, index) => {
		const { title, correct, wrong } = question;
		return {
			index,
			title,
			correct,
			wrong,
			unanswered: Math.max(0, report.playerCount - correct - wrong),
			accuracy: report.playerCount > 0 ? correct / report.playerCount : 0,
			scored: isScored(question)
		};
	});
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
	const scored = report.questions.filter(isScored);
	const correct = scored.reduce((sum, q) => sum + q.correct, 0);
	const wrong = scored.reduce((sum, q) => sum + q.wrong, 0);
	const answerable = scored.length * report.playerCount;
	return { correct, wrong, unanswered: Math.max(0, answerable - correct - wrong) };
}

/** Share of scored answers that were right, or undefined when nothing was scored. */
export function overallAccuracy(report: ReportBody): number | undefined {
	const answerable = scoredQuestionCount(report) * report.playerCount;
	return answerable > 0 ? outcomeTotals(report).correct / answerable : undefined;
}

/** An accuracy as the reports print it, with a dash where there was none to measure. */
export function formatAccuracy(accuracy: number | undefined): string {
	return accuracy === undefined ? '—' : `${Math.round(accuracy * 100)}%`;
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
	total: string;
	correct: string;
};

const plainSheet: ReportSheet = {
	separator: ',',
	name: 'Name',
	team: 'Team',
	total: 'Total',
	correct: 'Correct'
};

/**
 * Spreadsheets run a cell that starts like a formula, and players choose their own names and
 * answers. An apostrophe in front keeps it text. An amount like `-5 °C` can't do anything,
 * so it stays as it is.
 */
function asText(value: string): string {
	if (!/^[=+\-@\t\r]/.test(value)) return value;
	return /^[+-]?\d[\d.,]*\s*[\p{L}°%]*$/u.test(value) ? value : `'${value}`;
}

function escapeCsvField(value: string): string {
	return /[",;\n\r]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

function toCsv(rows: string[][], separator: string): string {
	return rows
		.map((row) => row.map((field) => escapeCsvField(asText(field))).join(separator))
		.join('\n');
}

/** The `1. ...`, `2. ...` column headings both exports share, so the two line up. */
function questionHeader(report: ReportBody): string[] {
	return report.questions.map((q, index) => `${index + 1}. ${q.title}`);
}

/**
 * The gradebook: what each player scored, ranked.
 *
 * Every field is escaped, because a player called `Smith, John` would otherwise shift every
 * column after it. Unscored questions keep their column, because dropping it would renumber
 * the rest and break the match with the response log, but leave the cell empty rather than
 * claim a zero. How many questions there were to get right is in the heading, because Excel
 * takes a cell saying `3/4` for a date.
 */
export function reportToCsv(report: ReportBody, sheet: ReportSheet = plainSheet): string {
	const header = [
		sheet.name,
		...questionHeader(report),
		sheet.total,
		`${sheet.correct} (/${scoredQuestionCount(report)})`
	];
	const rows = playerRows(report).map((row) => [
		row.name,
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
	const rows = toSorted(report.responses ?? [], ([a], [b]) => a.localeCompare(b)).map(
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
