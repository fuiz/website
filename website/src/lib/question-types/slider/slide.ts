import { limits } from '$lib/limits';
import * as m from '$lib/paraglide/messages.js';
import type { SlideType } from '../common/slideType';
import type { Body } from '../common/types';

/** The lowest and highest value a slider can stop on that count as right, if there are any */
export function acceptedStops(slide: Body<'Slider', unknown>): [number, number] | undefined {
	const { min, max, step } = slide.range;
	const tolerance = slide.tolerance ?? 0;
	// Tenths don't add up exactly
	const slack = 1e-9;
	const last = Math.floor((max - min) / step + slack);
	const from = Math.max(0, Math.ceil((slide.correct - tolerance - min) / step - slack));
	const to = Math.min(last, Math.floor((slide.correct + tolerance - min) / step + slack));
	return from <= to ? [min + from * step, min + to * step] : undefined;
}

export const slider: SlideType<'Slider'> = {
	label: () => m.slider(),
	template: () => 'slider',
	isScored: () => true,

	lint(slide) {
		const { min, max, step } = slide.range;
		if (!(max > min) || !(step > 0)) return 'empty_range';
		// With the server's allowance for tenths not adding up exactly
		if (Math.floor((max - min) / step + 1e-6) + 1 > limits.fuiz.slider.maxSteps)
			return 'too_many_stops';
		if (slide.correct < min || slide.correct > max) return 'correct_out_of_range';
		// Nobody could ever be right, or wrong where a step is longer than the whole range
		if (Math.floor((max - min) / step + 1e-6) < 1 || !acceptedStops(slide))
			return 'correct_between_stops';
		return undefined;
	}
};
