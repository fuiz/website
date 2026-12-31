import { isDegenerateShape } from '$lib/question-types/pin/shared/correctness';
import type { IdlessFuizConfig } from '$lib/types';

type Slide = IdlessFuizConfig['slides'][number];

/** Whether a slide can be gone through, which a question that was never finished can't be. */
function isPlayable(slide: Slide): boolean {
	if ('MultipleChoice' in slide) return slide.MultipleChoice.answers.some((a) => a.correct);
	if ('TypeAnswer' in slide) return slide.TypeAnswer.answers.some((answer) => answer.trim());
	if ('Order' in slide) return slide.Order.answers.length > 1;
	if ('Poll' in slide) return slide.Poll.answers.length > 0;
	if ('Pin' in slide) {
		const { media, correct_area } = slide.Pin;
		return !!media && !(correct_area && isDegenerateShape(correct_area));
	}
	return true;
}

/**
 * Whether there is a question to answer, and not only something to read. The client leaves out the
 * same slides, but pages offer practice before that is there.
 */
export const canPractice = (config: IdlessFuizConfig): boolean =>
	config.slides.some((slide) => isPlayable(slide) && !('InfoSlide' in slide));
