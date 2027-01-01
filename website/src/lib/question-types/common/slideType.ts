import type { QuestionType, TextOrMedia } from '$lib/types';
import type { LintIssue } from './lint';
import type { Body, IdlessBody } from './types';

/** What there is to know of a type of question without drawing it. Each says so in its `slide.ts`. */
export type SlideType<T extends QuestionType> = {
	/** What it is called */
	label: (slide: Body<T, unknown>) => string;
	/** The key of the template it could have been made from */
	template: (slide: Body<T, unknown>) => string;
	/** Whether there is a right answer, and so points to give */
	isScored: (slide: IdlessBody<T, unknown>) => boolean;
	/** The most serious thing wrong with it */
	lint: (slide: Body<T, unknown>) => LintIssue | undefined;
	/** Whether it is finished enough to practice. Left out where it always is. */
	isPlayable?: (slide: IdlessBody<T, unknown>) => boolean;
	/** Only for types with a list of answers, which another type can take over */
	answers?: {
		max: number;
		read: (slide: Body<T>) => Answer[];
		/** Gives a new question the answers of another one */
		write: (slide: Body<T>, answers: Answer[], max: number, isSameType: boolean) => void;
	};
};

/** An answer on its way from one type of question to another */
export type Answer = { text: string; correct: boolean; content?: TextOrMedia };

/** There is nothing to choose from, or to put in order, with only one answer. */
export function atLeastTwo(answers: Answer[], max: number): Answer[] {
	const blank: Answer = { text: '', correct: false };
	const missing = Math.max(0, 2 - answers.length);
	return [...answers.slice(0, max), ...Array<Answer>(missing).fill(blank)];
}
