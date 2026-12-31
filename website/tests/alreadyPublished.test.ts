import { describe, expect, it } from 'bun:test';
import { questionTexts, sameQuestion } from '../src/lib/questionTexts';
import { findInLibrary, waitingFor } from '../src/lib/server/alreadyPublished';
import { isUntitled } from '../src/lib/toPublish';

const question = (title: string, ...answers: string[]) => ({
	MultipleChoice: {
		title,
		answer_mode: 'SingleAnswer',
		media: { Image: { Url: { url: 'a.webp', alt: 'A picture' } } },
		answers: answers.map((Text, i) => ({ content: { Text }, correct: i === 0 }))
	}
});
const typed = { TypeAnswer: { title: 'Capital of France?', answers: ['Paris', 'paris'] } };

const original = {
	slides: [question('Largest planet?', 'Jupiter', 'Mars'), question('2 + 2?', '4', '5'), typed]
};

describe('questionTexts', () => {
	it('takes what people read, and neither pictures nor settings', () => {
		expect(questionTexts(original)).toEqual([
			['Largest planet?', 'Jupiter', 'Mars'],
			['2 + 2?', '4', '5'],
			['Capital of France?', 'Paris', 'paris']
		]);
	});

	it('finds the same question with its answers moved, but not with others', () => {
		const [first] = questionTexts(original);
		expect(sameQuestion(['largest  planet?', 'Mars', 'Jupiter '])).toBe(sameQuestion(first));
		expect(sameQuestion(['Largest planet?', 'Jupiter', 'Venus'])).not.toBe(sameQuestion(first));
	});
});

describe('findInLibrary', () => {
	const quiz = {
		id: 'one',
		title: 'Space',
		author: 'Fuiz Library',
		generated: true,
		slides_count: 3
	};
	/** The library server with one quiz in it, which a search finds or not */
	const library = (byTitle: boolean) =>
		(async (path: string) => {
			const { pathname } = new URL(path, 'http://localhost');
			const answer = {
				'/api/library/more': { results: byTitle ? [quiz] : [], total: 1, close: false },
				'/api/library/quiz/one': quiz,
				'/api/library/quiz/one/questions': { config: original }
			}[pathname];
			return answer ? Response.json(answer) : new Response('', { status: 404 });
		}) as typeof fetch;
	const keys = (slides: object[]) => questionTexts({ slides }).map(sameQuestion);
	const own = [question('Mine?', 'Yes', 'No'), question('Also mine?', 'Yes', 'No')];

	it('finds a copy by its title', async () => {
		const found = await findInLibrary(
			{ title: 'Space', questions: keys(original.slides) },
			library(true)
		);
		expect(found).toMatchObject({
			fuiz: { id: 'one', title: 'Space', generated: true, slides_count: 3 },
			all: true
		});
	});

	it('finds a renamed copy when it was made on this device', async () => {
		const quiz = { title: 'Mine', questions: keys([...original.slides, own[0]]) };
		expect(await findInLibrary(quiz, library(false))).toBeUndefined();
		expect(await findInLibrary({ ...quiz, source: 'one' }, library(false))).toMatchObject({
			fuiz: { id: 'one' },
			all: false
		});
	});

	it('leaves alone a quiz with the same title and other questions', async () => {
		const questions = keys([...own, original.slides[0]]);
		expect(await findInLibrary({ title: 'Space', questions }, library(true))).toBeUndefined();
		expect(await findInLibrary({ title: 'Space', questions: [] }, library(true))).toBeUndefined();
	});
});

it('waitingFor finds the open request for the same title', () => {
	const open = [
		{ title: '[Submission] Birds', url: 'a' },
		{ title: '[Submission]  bbt', url: 'b' }
	];
	expect(waitingFor(' bbt', open)?.url).toBe('b');
	expect(waitingFor('Bird', open)).toBeUndefined();
});

it('isUntitled knows the starting name in every language', () => {
	for (const title of ['', '  ', 'New Quiz', 'Unbenannt '])
		expect([title, isUntitled(title)]).toEqual([title, true]);
	expect(isUntitled('New Quizzes of 2026')).toBe(false);
});
