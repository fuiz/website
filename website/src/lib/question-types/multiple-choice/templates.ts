import { limits } from '$lib/limits';
import * as m from '$lib/paraglide/messages.js';
import MultipleChoice from '~icons/custom/slide-multiple-choice';
import TrueFalse from '~icons/custom/slide-true-false';
import type { SlideTemplate } from '../common/slideTemplate';

const usual = limits.fuiz.multipleChoice;

export const multipleChoice: SlideTemplate[] = [
	{
		key: 'quiz',
		group: 'test',
		icon: MultipleChoice,
		label: m.multiple_choice,
		description: m.multiple_choice_desc,
		create: (id) => ({
			MultipleChoice: {
				title: '',
				media: undefined,
				introduce_question: usual.introduceQuestion,
				time_limit: usual.defaultTimeLimit,
				points_awarded: usual.pointsAwarded,
				answers: [
					{ content: { Text: '' }, correct: false, id: 0 },
					{ content: { Text: '' }, correct: false, id: 1 }
				]
			},
			id
		})
	},
	{
		key: 'true-false',
		group: 'test',
		icon: TrueFalse,
		label: m.true_or_false,
		description: m.true_or_false_desc,
		// A true/false question is a two-option quiz; pre-filling the options is
		// the whole difference, so it shares the multiple-choice slide type.
		create: (id) => ({
			MultipleChoice: {
				title: '',
				media: undefined,
				introduce_question: usual.introduceQuestion,
				time_limit: usual.defaultTimeLimit,
				points_awarded: usual.pointsAwarded,
				answers: [
					{ content: { Text: m.answer_true() }, correct: true, id: 0 },
					{ content: { Text: m.answer_false() }, correct: false, id: 1 }
				]
			},
			id
		})
	}
];
