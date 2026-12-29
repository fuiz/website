import { describe, expect, it } from 'bun:test';
import { exampleQuestion, isExample, quizFrom, withTitle } from '../src/lib/landing/firstQuestion';

const example = exampleQuestion();
const answersOf = (question: Parameters<typeof quizFrom>[0]) => {
	const [slide] = quizFrom(question).slides;
	return 'MultipleChoice' in slide
		? slide.MultipleChoice.answers.map(({ content }) => content.Text)
		: [];
};

describe('the question on the main page', () => {
	it('starts as the example, with a place left', () => {
		expect(isExample(example, example)).toBe(true);
		expect(example.answers).toHaveLength(4);
		expect(example.answers[3]).toBe('');
	});

	it("loses the example's answers when another question takes its place", () => {
		const typed = withTitle(example, 'W', example);
		expect(typed.answers).toEqual(['', '', '', '']);
	});

	it('keeps them when the example is only changed a little', () => {
		const changed = withTitle(example, `${example.title}?`, example);
		expect(changed.answers).toEqual(example.answers);
		expect(isExample(changed, example)).toBe(false);
	});

	it('keeps answers written before the question', () => {
		const written = { ...example, answers: example.answers.with(1, 'Hedgehog') };
		expect(withTitle(written, 'B', example).answers).toEqual(['', 'Hedgehog', '', '']);
	});

	it('goes to the editor with what was written, and room for two answers at least', () => {
		expect(answersOf(example)).toEqual(example.answers.slice(0, 3));
		expect(answersOf({ title: 'Why?', answers: ['', ' ', '', 'Because'] })).toEqual([
			'Because',
			''
		]);
	});
});
