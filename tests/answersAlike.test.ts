import { expect, it } from 'bun:test';
import { answersAlike } from '../src/lib/question-types/type-answer/shared';

it('finds accepted answers of which one is enough', () => {
	expect(answersAlike(['Rome', 'Paris', ' paris'], false)).toEqual(['Paris', 'paris']);
	expect(answersAlike(['Paris', 'paris'], true)).toBeUndefined();
	expect(answersAlike(['L’eau', "L'eau"], true)).toEqual(['L’eau', "L'eau"]);
	expect(answersAlike(['Paris', 'Paris', '', ''], false)).toBeUndefined();
});
