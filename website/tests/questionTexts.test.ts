import { describe, expect, it } from 'bun:test';
import { isUntitled } from '../src/lib/library/toPublish';
import { questionTexts } from '../src/lib/quiz/questionTexts';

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
});

it('isUntitled knows the starting name in every language', () => {
	for (const title of ['', '  ', 'New Quiz', 'Unbenannt '])
		expect([title, isUntitled(title)]).toEqual([title, true]);
	expect(isUntitled('New Quizzes of 2026')).toBe(false);
});
