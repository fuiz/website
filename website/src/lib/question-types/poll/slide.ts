import { answerText, isBlank } from '$lib/answers';
import { limits } from '$lib/limits';
import * as m from '$lib/paraglide/messages.js';
import { byteLength, newId } from '$lib/text/typing';
import { hasDuplicates } from '../common/lint';
import { atLeastTwo, type SlideType } from '../common/slideType';

export const poll: SlideType<'Poll'> = {
	label: () => m.poll(),
	template: () => 'poll',
	isScored: () => false,
	isPlayable: ({ answers }) => answers.length > 0,

	lint({ answers }) {
		if (answers.length === 0) return 'no_answers';
		if (answers.some(({ content }) => isBlank(content))) return 'empty_answer';
		const texts = answers.flatMap(({ content }) => content.Text ?? []);
		if (hasDuplicates(texts)) return 'duplicate_answers';
		if (texts.some((text) => byteLength(text) > limits.fuiz.maxAnswerTextLength))
			return 'text_too_long';
		return undefined;
	},

	answers: {
		max: limits.fuiz.poll.maxAnswerCount,
		read: ({ answers }) =>
			answers.map(({ content }) => ({ text: answerText(content), correct: false, content })),
		write(slide, answers, max) {
			slide.answers = atLeastTwo(answers, max).map(({ text, content = { Text: text } }) => ({
				content,
				id: newId()
			}));
		}
	}
};
