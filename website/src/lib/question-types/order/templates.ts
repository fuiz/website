import { limits } from '$lib/limits';
import * as m from '$lib/paraglide/messages.js';
import Ranking from '~icons/custom/slide-ranking';
import type { SlideTemplate } from '../common/slideTemplate';

const usual = limits.fuiz.order;

export const order: SlideTemplate[] = [
	{
		key: 'puzzle',
		group: 'test',
		icon: Ranking,
		label: m.puzzle,
		description: m.puzzle_desc,
		create: (id) => ({
			Order: {
				title: '',
				introduce_question: usual.introduceQuestion,
				time_limit: usual.defaultTimeLimit,
				points_awarded: usual.pointsAwarded,
				axis_labels: { from: '', to: '' },
				answers: [
					{ text: '', id: 0 },
					{ text: '', id: 1 }
				]
			},
			id
		})
	}
];
