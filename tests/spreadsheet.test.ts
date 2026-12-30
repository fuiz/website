import { describe, expect, test } from 'bun:test';
import JSZip from 'jszip';
import { quizFromRows } from '../src/lib/spreadsheet/quiz';
import { decodeText, readCsv, readXlsx } from '../src/lib/spreadsheet/read';
import { ownNames, templateRows, xlsxFiles } from '../src/lib/spreadsheet/template';
import type { IdlessFullFuizConfig } from '../src/lib/types';

async function rowsOf(archive: JSZip) {
	return await readXlsx(Object.keys(archive.files), (path) => archive.files[path].async('string'));
}
const fixture = async (name: string) =>
	rowsOf(
		await JSZip.loadAsync(await Bun.file(`${import.meta.dir}/fixtures/${name}`).arrayBuffer())
	);

/** A question in short: what it asks, and its answers with a star at the right ones */
const short = ({ slides }: IdlessFullFuizConfig) =>
	slides.map((slide) => {
		if ('MultipleChoice' in slide) {
			const { title, answers, time_limit } = slide.MultipleChoice;
			const texts = answers.map(({ content, correct }) => content.Text + (correct ? '*' : ''));
			return [title, ...texts, time_limit];
		}
		if ('TypeAnswer' in slide)
			return ['typed', slide.TypeAnswer.title, ...slide.TypeAnswer.answers];
		if ('Poll' in slide) return ['poll', slide.Poll.title, slide.Poll.answers.length];
		return Object.keys(slide);
	});
const fromCsv = (text: string) => short(quizFromRows(readCsv(text), 'Quiz', ownNames()));

describe('cells of a spreadsheet', () => {
	test('quotes, new lines and commas in a cell', () => {
		expect(readCsv('a,"b, ""c""\nd",e\r\nf,,\n')).toEqual([
			['a', 'b, "c"\nd', 'e'],
			['f', '', '']
		]);
	});

	test('parted by semicolons or tabs', () => {
		expect(readCsv('a;b,1;c\n')).toEqual([['a', 'b,1', 'c']]);
		expect(readCsv('a\tb, c\td')).toEqual([['a', 'b, c', 'd']]);
		expect(readCsv('sep=;\na;b')).toEqual([['a', 'b']]);
	});

	test('text as Windows saves it', () => {
		expect(decodeText(new Uint8Array([0xff, 0xfe, 0xe9, 0]))).toBe('é');
		expect(decodeText(new Uint8Array([0x63, 0xe9]))).toBe('cé');
		expect(decodeText(new TextEncoder().encode('\ufeffcé'))).toBe('cé');
	});
});

test('the places of the right answers with the commas of other languages', () => {
	for (const places of ['1, 3', '1、3', '1，3', '1، 3']) {
		const names = ['Question', 'Answer 1', 'Answer 2', 'Answer 3', 'Correct answers (1, 2…)'];
		const quiz = quizFromRows([names, ['Q', 'a', 'b', 'c', places]], 'Quiz', ownNames());
		expect(short(quiz)[0].slice(0, 4)).toEqual(['Q', 'a*', 'b', 'c*']);
	}
});

describe('quizzes from the templates of others', () => {
	test("Kahoot's, with numbers, percentages, days and more than one right answer", async () => {
		expect(short(quizFromRows(await fixture('kahoot.xlsx'), 'Quiz'))).toEqual([
			['What is 2 + 2?', '3', '4*', '5', '6', 20000],
			['Which are fruits?', 'Apple*', 'Carrot', 'Pear & plum*', 120000],
			['The sun is a star', 'True*', 'False', 10000],
			['How much is a half?', '50%*', '25%', '10%', '75%', 30000],
			['When did the war end?', expect.stringMatching(/11.*1918\*/), expect.anything(), 240000]
		]);
	});

	test("Quizizz's, with other types and explanations", async () => {
		const quiz = quizFromRows(await fixture('quizizz.xlsx'), 'Quiz');
		expect(short(quiz)).toEqual([
			['Capital of France?', 'Paris*', 'Lyon', 'Nice', 'Lille', 30000],
			['Evens', '1', '2*', '3', '4*', 20000],
			['typed', 'H2O is…', 'water', 'Water'],
			['poll', 'Favourite?', 2],
			['FreeText']
		]);
		expect(quiz.slides[0]).toMatchObject({
			MultipleChoice: { explanation: 'It is on the Seine.' }
		});
	});

	test("Blooket's and Gimkit's", () => {
		expect(
			fromCsv(
				'Question #,Question Text,Answer 1,Answer 2,Answer 3,Answer 4,Time Limit (sec),Correct Answer(s)\n1,Hi?,a,b,,,20,2'
			)
		).toEqual([['Hi?', 'a', 'b*', 20000]]);
		expect(
			fromCsv('Question,Correct Answer,Incorrect Answer 1,Incorrect Answer 2\nHi?,a,b,c')
		).toEqual([['Hi?', 'a*', 'b', 'c', 30000]]);
	});
});

describe('quizzes from sheets of their own', () => {
	test('the right answer by its letter or its words', () => {
		expect(fromCsv('Question,Option A,Option B,Correct\nHi?,x,y,B\nHo?,x,y,X')).toEqual([
			['Hi?', 'x', 'y*', 30000],
			['Ho?', 'x*', 'y', 30000]
		]);
	});

	test('without names, or in a language it does not know', () => {
		expect(fromCsv('Hi?,a,b,c,d,20,1\nHo?,a,b,c,,30,"2,3"')).toEqual([
			['Hi?', 'a*', 'b', 'c', 'd', 20000],
			['Ho?', 'a', 'b*', 'c*', 30000]
		]);
		expect(fromCsv('Kysymys,V1,V2,V3,Aika,Oikea\nHi?,a,b,c,20,1\nHo?,1,2,3,30,3')).toEqual([
			['Hi?', 'a*', 'b', 'c', 20000],
			['Ho?', '1', '2', '3*', 30000]
		]);
	});

	test('a question and its answer are for typing', () => {
		expect(fromCsv('Capital of France?,Paris\nCapital of Italy?,Rome')).toEqual([
			['typed', 'Capital of France?', 'Paris'],
			['typed', 'Capital of Italy?', 'Rome']
		]);
	});

	test('nothing to ask is no quiz', () => {
		for (const none of ['', '\n\n', 'just some words\nand more']) {
			expect(() => fromCsv(none)).toThrow();
		}
	});
});

test('our own template opens as the quiz in it', async () => {
	const archive = new JSZip();
	for (const [path, text] of Object.entries(xlsxFiles(templateRows(), [40])))
		archive.file(path, text);
	const rows = await rowsOf(archive);
	expect(short(quizFromRows(rows, 'Quiz', ownNames()))).toEqual([
		['Which animal sleeps the most?', 'Koala*', 'Cat', 'Sloth', 30000]
	]);
	expect(rows[0]).toHaveLength(8);
	for (const names of ownNames()) {
		const row = [
			names.question,
			`${names.answer} 1`,
			`${names.answer} 2`,
			names.time,
			names.correct
		];
		const quiz = quizFromRows([row, ['7?', '7', '8', '20', '2']], 'Quiz', ownNames());
		expect(short(quiz)).toEqual([['7?', '7', '8*', 20000]]);
	}
});
