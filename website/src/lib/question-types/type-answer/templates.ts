import { limits } from '$lib/limits';
import * as m from '$lib/paraglide/messages.js';
import ShortAnswer from '~icons/custom/slide-short-answer';
import type { SlideTemplate } from '../common/slideTemplate';

const usual = limits.fuiz.typeAnswer;

export const typeAnswer: SlideTemplate[] = [
	{
		key: 'type-answer',
		group: 'test',
		icon: ShortAnswer,
		label: m.short_answer,
		description: m.short_answer_desc,
		create: (id) => ({
			TypeAnswer: {
				title: '',
				introduce_question: usual.introduceQuestion,
				time_limit: usual.defaultTimeLimit,
				points_awarded: usual.pointsAwarded,
				case_sensitive: false,
				answers: [{ text: '', id: 0 }]
			},
			id
		})
	}
];
