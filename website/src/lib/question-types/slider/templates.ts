import { limits } from '$lib/limits';
import * as m from '$lib/paraglide/messages.js';
import Slider from '~icons/custom/slide-slider';
import type { SlideTemplate } from '../common/slideTemplate';

const usual = limits.fuiz.slider;

export const slider: SlideTemplate[] = [
	{
		key: 'slider',
		group: 'test',
		icon: Slider,
		label: m.slider,
		description: m.slider_desc,
		create: (id) => ({
			Slider: {
				title: '',
				introduce_question: usual.introduceQuestion,
				time_limit: usual.defaultTimeLimit,
				points_awarded: usual.pointsAwarded,
				range: { min: 0, max: 100, step: 1 },
				correct: 50,
				tolerance: 5
			},
			id
		})
	}
];
