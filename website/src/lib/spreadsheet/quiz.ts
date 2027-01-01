import { limits } from '$lib/limits';
import { fitBytes, oneLine } from '$lib/text/typing';
import type { IdlessFullFuizConfig } from '$lib/types';
import type { Rows } from './read';

type Slide = IdlessFullFuizConfig['slides'][number];

/** What a column is about */
type Column = 'question' | 'answer' | 'wrong' | 'correct' | 'time' | 'explanation' | 'type';

/**
 * What columns are called in the templates teachers already have: those of Kahoot, Quizizz,
 * Blooket and Gimkit. Longer names come first: "Question Type" isn't the question.
 */
const NAMES: [RegExp, Column | undefined][] = [
	[/^(?:question|item)?\s*type\b/, 'type'],
	[/^(?:question|item)\s*(?:#|no\b|number|id\b)/, undefined],
	[/^(?:answer\s+)?explanation/, 'explanation'],
	[/^time/, 'time'],
	[/^correct/, 'correct'],
	[/^(?:incorrect|wrong)/, 'wrong'],
	[/^(?:question|prompt)/, 'question'],
	[/^(?:answer|option|choice)\b/, 'answer']
];

/** The names of our own template, in every language */
export type OwnNames = Record<'question' | 'answer' | 'correct' | 'time' | 'explanation', string>[];

function columnCalled(name: string, own: OwnNames): Column | undefined {
	const called = oneLine(name).trim().toLowerCase();
	if (!called) return undefined;
	for (const names of own) {
		for (const [column, its] of Object.entries(names)) {
			const known = its.toLowerCase();
			if (column === 'answer' ? called.replace(/\s*\d+$/, '') === known : called === known) {
				return column as Column;
			}
		}
	}
	return NAMES.find(([pattern]) => pattern.test(called))?.[1];
}

/** `1,3` or `1`: which answers are right, counted from one */
const isPlaces = (cell: string) => /^\s*[1-8](?:\s*[,;./&，、；،؛\s]\s*[1-8])*\s*$/.test(cell);
const isNumber = (cell: string) => /^\s*\d+(?:[.,]\d+)?\s*$/.test(cell);

/** What each column is, and which row the questions start on */
function columnsOf(rows: Rows, own: OwnNames): { columns: (Column | undefined)[]; first: number } {
	// Kahoot's has its name and some advice above
	for (const [i, row] of rows.slice(0, 20).entries()) {
		const columns = row.map((cell) => columnCalled(cell, own));
		const others = columns.filter((column) => column && column !== 'question').length;
		if (others > 0 && columns.includes('question')) return { columns, first: i + 1 };
	}

	// In a language we don't know, or without names: what is in the columns has to tell
	const start = rows.findIndex((row) => row.filter((cell) => cell.trim()).length > 1);
	if (start === -1) return { columns: [], first: rows.length };
	const from = rows.slice(start);
	const width = Math.max(...from.map((row) => row.length));
	/** Whether a column has this in it, but for a name at the top */
	const isAll = (column: number, test: (cell: string) => boolean) => {
		const cells = from.slice(1).map((row) => row[column] ?? '');
		return cells.some((cell) => cell.trim()) && cells.every((cell) => !cell.trim() || test(cell));
	};
	const question = isAll(0, isNumber) ? 1 : 0;
	let correct = width - 1;
	while (correct > question && !isAll(correct, isPlaces)) correct--;
	const hasCorrect = correct > question + 1;
	const isNamed = hasCorrect && !isPlaces(from[0][correct] ?? '');
	const times = [5, 10, 20, 30, 60, 90, 120, 240];
	const hasTime =
		hasCorrect &&
		isAll(correct - 1, (cell) => times.includes(Number(cell))) &&
		correct > question + 2;
	const columns = Array.from({ length: width }, (_, i): Column | undefined => {
		if (i < question) return undefined;
		if (i === question) return 'question';
		if (hasCorrect && i === correct) return 'correct';
		if (hasTime && i === correct - 1) return 'time';
		if (hasCorrect && i > correct) return i === correct + 1 ? 'explanation' : undefined;
		return 'answer';
	});
	return { columns, first: start + (isNamed ? 1 : 0) };
}

/** Which answers a cell says are right: by their places, their letters, or in their own words */
function rightAnswers(cell: string, answers: string[]): Set<number> {
	const alike = (text: string) => oneLine(text).trim().toLowerCase();
	const inWords = (words: string) => answers.findIndex((answer) => alike(answer) === alike(words));
	const parts = cell.split(/[,;./&，、；،؛\s]+/).filter((part) => part);
	const letters = parts.every((part) => /^[a-h]$/i.test(part));
	const places = letters
		? parts.map((part) => part.toLowerCase().charCodeAt(0) - 97)
		: isPlaces(cell)
			? parts.map((part) => Number(part) - 1)
			: [];
	const found = places.length && places.every((place) => answers[place]) ? places : [];
	if (found.length) return new Set(found);
	const whole = inWords(cell);
	return new Set(
		whole === -1
			? cell
					.split(/[,;，、；،؛\n]/)
					.map(inWords)
					.filter((i) => i !== -1)
			: [whole]
	);
}

/** The shortest limit that leaves at least this many seconds */
function timeLimit(seconds: string | undefined, usual: number): number {
	const time = Number.parseFloat(seconds ?? '') * 1000;
	if (!(time > 0)) return usual;
	const allowed = limits.fuiz.multipleChoice.allowedTimeLimits.filter((limit) => limit !== null);
	return allowed.find((limit) => limit >= time) ?? allowed[allowed.length - 1];
}

/** The quiz that a spreadsheet holds, with a question in each row. Throws when there is none. */
export function quizFromRows(rows: Rows, title: string, own: OwnNames = []): IdlessFullFuizConfig {
	const { columns, first } = columnsOf(rows, own);
	const { fuiz } = limits;
	const slides: Slide[] = [];
	for (const row of rows.slice(first)) {
		if (slides.length === fuiz.maxSlidesCount) break;
		const cells = (column: Column) =>
			columns.flatMap((its, i) => (its === column ? [(row[i] ?? '').trim()] : []));
		const asked = cells('question').find((cell) => cell);
		if (!asked) continue;
		const fit = (text: string) => fitBytes(text, fuiz.maxAnswerTextLength);
		const written = cells('answer');
		const [correct = ''] = cells('correct');
		const [type = ''] = cells('type');
		const wrong = cells('wrong').filter((cell) => cell);
		// Where the right answer has a column to itself, it is written out in it
		const all = written.some((cell) => cell) ? written : [correct, ...wrong];
		const right = written.some((cell) => cell) ? rightAnswers(correct, written) : new Set([0]);
		const answers = all
			.map((text, i) => ({ text: fit(oneLine(text)), correct: right.has(i) }))
			.filter(({ text }) => text)
			.slice(0, fuiz.multipleChoice.maxAnswerCount);
		const isWritten = /blank|type|short/i.test(type);

		const { introduceQuestion, pointsAwarded, defaultTimeLimit } = fuiz.multipleChoice;
		const base = {
			title: fitBytes(asked, fuiz.multipleChoice.maxTitleLength),
			introduce_question: introduceQuestion
		};
		const [time] = cells('time');
		const why = fitBytes(
			cells('explanation').find((cell) => cell) ?? '',
			fuiz.maxExplanationLength
		);
		const scored = { ...base, points_awarded: pointsAwarded, ...(why && { explanation: why }) };

		if (/poll|survey/i.test(type) && answers.length) {
			slides.push({
				Poll: {
					...base,
					time_limit: timeLimit(time, fuiz.poll.defaultTimeLimit),
					points_awarded: 0,
					answers: answers.map(({ text }) => ({ Text: text }))
				}
			});
		} else if (/open/i.test(type) || !answers.length) {
			slides.push({
				FreeText: {
					...base,
					time_limit: timeLimit(time, fuiz.freeText.defaultTimeLimit),
					points_awarded: 0,
					mode: 'OpenEnded',
					max_entries: fuiz.freeText.openEndedEntries,
					max_entry_length: fuiz.freeText.openEndedEntryLength
				}
			});
		} else if (isWritten || answers.length === 1) {
			slides.push({
				TypeAnswer: {
					...scored,
					time_limit: timeLimit(time, fuiz.typeAnswer.defaultTimeLimit),
					case_sensitive: false,
					answers: answers.map(({ text }) => text)
				}
			});
		} else {
			slides.push({
				MultipleChoice: {
					...scored,
					time_limit: timeLimit(time, defaultTimeLimit),
					// Where all of them have to be ticked, unlike Kahoot, where any one of them is right
					...(/checkbox|multi.*select/i.test(type) && { answer_mode: 'MultipleAnswers' }),
					answers: answers.map(({ text, correct }) => ({ correct, content: { Text: text } }))
				}
			});
		}
	}
	if (!slides.length || slides.every((slide) => 'FreeText' in slide)) {
		throw new Error('no questions in the spreadsheet');
	}
	return { title: fitBytes(title, fuiz.maxTitleLength), slides };
}
