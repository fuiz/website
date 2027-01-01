import { answerText, isBlank } from '$lib/answers';
import { limits } from '$lib/limits';
import * as m from '$lib/paraglide/messages.js';
import { byteLength, newId } from '$lib/text/typing';
import { hasDuplicates } from '../common/lint';
import { atLeastTwo, type SlideType } from '../common/slideType';
import type { Body } from '../common/types';
import { isTrueFalse } from './shared/trueFalse';

const asksTrueFalse = (slide: Body<'MultipleChoice', unknown>) =>
	isTrueFalse(slide.answers.map(({ content }) => content.Text ?? ''));

export const multipleChoice: SlideType<'MultipleChoice'> = {
	label: (slide) => (asksTrueFalse(slide) ? m.true_or_false() : m.multiple_choice()),
	template: (slide) => (asksTrueFalse(slide) ? 'true-false' : 'quiz'),
	isScored: () => true,
	isPlayable: ({ answers }) => answers.some(({ correct }) => correct),

	lint({ title, answers }) {
		if (answers.length === 0) return 'no_answers';
		if (answers.every(({ correct }) => !correct)) return 'no_correct';
		if (answers.some(({ content }) => isBlank(content))) return 'empty_answer';
		if (hasDuplicates(answers.flatMap(({ content }) => content.Text ?? [])))
			return 'duplicate_answers';
		// The server counts bytes here, and starts no game past them
		if (byteLength(title) > limits.fuiz.multipleChoice.maxTitleLength) return 'text_too_long';
		return undefined;
	},

	answers: {
		max: limits.fuiz.multipleChoice.maxAnswerCount,
		read: ({ answers }) =>
			answers.map(({ content, correct }) => ({ text: answerText(content), correct, content })),
		write(slide, answers, max, isSameType) {
			// True or false brings its own answers
			if (slide.answers.some(({ content }) => !isBlank(content))) return;
			const choices = atLeastTwo(answers, max);
			slide.answers = choices.map(({ text, correct, content = { Text: text } }) => ({
				content,
				correct,
				id: newId()
			}));
			// Only true or false gets here from the same type: room for the choices it lacked
			if (isSameType && choices.length < max) {
				slide.answers.push({ content: { Text: '' }, correct: false, id: newId() });
			}
		}
	}
};
