import { describe, expect, it } from 'bun:test';
import { introduceQuestions } from '../src/lib/quiz/canonicalize';
import type { IdlessFuizConfig } from '../src/lib/types';

const slide = (introduce_question?: number | null) => ({
	MultipleChoice: {
		title: 'Q',
		points_awarded: 1000,
		time_limit: 20000,
		answers: [],
		...(introduce_question === undefined ? {} : { introduce_question })
	}
});

describe('introduceQuestions', () => {
	it('fills in only what is missing', () => {
		const config: IdlessFuizConfig = {
			title: 'T',
			slides: [slide(), slide(0), slide(null), slide(10000)]
		};
		expect(introduceQuestions(config)).toEqual({
			title: 'T',
			slides: [slide(5000), slide(0), slide(null), slide(10000)]
		});
	});
});
