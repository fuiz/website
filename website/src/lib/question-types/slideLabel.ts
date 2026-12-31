import * as m from '$lib/paraglide/messages.js';
import type { GenericSlide } from '$lib/types';
import { isTrueFalse, trueFalsePairs } from './trueFalse';

/** The name of a slide's type, as the create sidebar shows it */
export function slideTypeLabel<T>(slide: GenericSlide<T>): string {
	if ('MultipleChoice' in slide) {
		const texts = slide.MultipleChoice.answers.map(({ content }) => content.Text ?? '');
		return isTrueFalse(texts, trueFalsePairs()) ? m.true_or_false() : m.multiple_choice();
	}
	if ('TypeAnswer' in slide) return m.short_answer();
	if ('Order' in slide) return m.puzzle();
	if ('Slider' in slide) return m.slider();
	if ('Poll' in slide) return m.poll();
	if ('Scale' in slide) return slide.Scale.style === 'Nps' ? m.nps_scale() : m.scale();
	// a pin slide without a target is a drop pin, where every placement counts
	if ('Pin' in slide) return slide.Pin.correct_area === null ? m.drop_pin() : m.pin_answer();
	if ('FreeText' in slide) {
		return slide.FreeText.mode === 'OpenEnded' ? m.open_ended() : m.word_cloud();
	}
	if ('Brainstorm' in slide) return m.brainstorm();
	return m.info_slide();
}
