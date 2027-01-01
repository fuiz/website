import { limits } from '$lib/limits';
import * as m from '$lib/paraglide/messages.js';
import DropPin from '~icons/custom/slide-drop-pin';
import PinAnswer from '~icons/custom/slide-pin-answer';
import type { SlideTemplate } from '../common/slideTemplate';

const usual = limits.fuiz.pin;

export const pin: SlideTemplate[] = [
	{
		key: 'pin-answer',
		group: 'test',
		icon: PinAnswer,
		label: m.pin_answer,
		description: m.pin_answer_desc,
		create: (id) => ({
			Pin: {
				title: '',
				introduce_question: usual.introduceQuestion,
				time_limit: usual.defaultTimeLimit,
				points_awarded: usual.pointsAwarded,
				correct_area: {
					Ellipse: { center: { x: 0.5, y: 0.5 }, radius_x: 0.15, radius_y: 0.2 }
				}
			},
			id
		})
	},
	{
		key: 'drop-pin',
		group: 'opinion',
		icon: DropPin,
		label: m.drop_pin,
		description: m.drop_pin_desc,
		// The same board as a pin answer, minus the target: nothing is right.
		create: (id) => ({
			Pin: {
				title: '',
				introduce_question: usual.introduceQuestion,
				time_limit: usual.defaultTimeLimit,
				points_awarded: 0,
				correct_area: null
			},
			id
		})
	}
];
