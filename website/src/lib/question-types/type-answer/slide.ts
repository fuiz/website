import { limits } from '$lib/limits';
import * as m from '$lib/paraglide/messages.js';
import { newId } from '$lib/text/typing';
import { lintTexts } from '../common/lint';
import type { SlideType } from '../common/slideType';

export const typeAnswer: SlideType<'TypeAnswer'> = {
	label: () => m.short_answer(),
	template: () => 'type-answer',
	isScored: () => true,
	isPlayable: ({ answers }) => answers.some((answer) => answer.trim()),
	lint: ({ answers }) => lintTexts(answers),

	answers: {
		max: limits.fuiz.typeAnswer.maxAnswerCount,
		read: ({ answers }) => answers.map(({ text }) => ({ text, correct: true })),
		write(slide, answers, max) {
			const right = answers.filter(({ correct }) => correct);
			// Every answer listed there is accepted
			slide.answers = (right.length ? right : answers)
				.slice(0, max)
				.map(({ text }) => ({ text, id: newId() }));
		}
	}
};
