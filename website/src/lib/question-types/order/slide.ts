import { limits } from '$lib/limits';
import * as m from '$lib/paraglide/messages.js';
import { newId } from '$lib/text/typing';
import { lintTexts } from '../common/lint';
import { atLeastTwo, type SlideType } from '../common/slideType';

export const order: SlideType<'Order'> = {
	label: () => m.puzzle(),
	template: () => 'puzzle',
	isScored: () => true,
	isPlayable: ({ answers }) => answers.length > 1,
	lint: ({ answers }) => lintTexts(answers),

	answers: {
		max: limits.fuiz.order.maxAnswerCount,
		read: ({ answers }) => answers.map(({ text }) => ({ text, correct: false })),
		write(slide, answers, max) {
			slide.answers = atLeastTwo(answers, max).map(({ text }) => ({ text, id: newId() }));
		}
	}
};
