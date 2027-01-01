import * as m from '$lib/paraglide/messages.js';
import type { SlideType } from '../common/slideType';
import { isDegenerateShape } from './shared/correctness';

export const pin: SlideType<'Pin'> = {
	// A pin slide without a target is a drop pin, where every placement counts
	label: ({ correct_area }) => (correct_area === null ? m.drop_pin() : m.pin_answer()),
	template: ({ correct_area }) => (correct_area ? 'pin-answer' : 'drop-pin'),
	isScored: ({ correct_area }) => !!correct_area,
	isPlayable: ({ media, correct_area }) =>
		!!media && !(correct_area && isDegenerateShape(correct_area)),

	lint({ media, correct_area }) {
		// There is nothing to aim at, or even to look at, without an image.
		if (!media) return 'no_media';
		// A target that encloses no area means nobody can ever be right.
		if (correct_area && isDegenerateShape(correct_area)) return 'no_target';
		return undefined;
	}
};
