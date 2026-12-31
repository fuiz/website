import { describe, expect, test } from 'bun:test';
import { wordDue } from '../src/routes/[[locale]]/play/wordDue';

describe('wordDue', () => {
	test('is what is left of the time limit', () => {
		expect(wordDue({ MultipleChoice: { AnswersAnnouncement: { duration: 30000 } } })).toBe(30000);
		expect(wordDue({ InfoSlide: { ContentAnnouncement: { duration: 5000 } } })).toBe(5000);
	});

	test('is unknown when the host decides', () => {
		expect(wordDue({ Poll: { AnswersAnnouncement: { duration: null } } })).toBeUndefined();
		expect(wordDue({ Poll: { AnswersResults: { results: null } } })).toBeUndefined();
		expect(wordDue({ Poll: { AnswersCount: 3 } })).toBeUndefined();
	});

	test('is unknown once the time has run out', () => {
		expect(wordDue({ Slider: { AnswersAnnouncement: { duration: 0 } } })).toBeUndefined();
	});

	test('is unknown between slides', () => {
		expect(wordDue({ Game: { Score: { duration: 10 } } })).toBeUndefined();
		expect(wordDue({ Game: 'NameChoose' })).toBeUndefined();
	});
});
