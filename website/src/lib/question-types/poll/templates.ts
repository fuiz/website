import { limits } from '$lib/limits';
import * as m from '$lib/paraglide/messages.js';
import Poll from '~icons/custom/slide-poll';
import type { SlideTemplate } from '../common/slideTemplate';

const usual = limits.fuiz.poll;

export const poll: SlideTemplate[] = [
	{
		key: 'poll',
		group: 'opinion',
		icon: Poll,
		label: m.poll,
		description: m.poll_desc,
		create: (id) => ({
			Poll: {
				title: '',
				introduce_question: usual.introduceQuestion,
				time_limit: usual.defaultTimeLimit,
				points_awarded: 0,
				answers: [
					{ content: { Text: '' }, id: 0 },
					{ content: { Text: '' }, id: 1 }
				]
			},
			id
		})
	}
];
