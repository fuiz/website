import { isBlank } from '$lib/answers';
import { limits } from '$lib/limits';
import type {
	GenericBrainstormSlide,
	GenericFreeTextSlide,
	GenericFuizConfig,
	GenericInfoSlide,
	GenericMultipleChoiceSlide,
	GenericOrderSlide,
	GenericPinSlide,
	GenericPollSlide,
	GenericScaleSlide,
	GenericSlide,
	GenericSliderSlide,
	GenericTypeAnswer
} from '$lib/types';
import { byteLength } from '$lib/typing';
import { isDegenerateShape } from './pin/shared/correctness';

export type LintIssue =
	| 'no_answers'
	| 'no_correct'
	| 'empty_answer'
	| 'duplicate_answers'
	| 'no_media'
	| 'no_target'
	| 'correct_out_of_range'
	| 'correct_between_stops'
	| 'too_many_stops'
	| 'empty_range'
	| 'empty_slide'
	| 'no_entries'
	| 'text_too_long';

function hasDuplicates(values: string[]): boolean {
	return new Set(values.map((value) => value.trim())).size !== values.length;
}

export function lintMultipleChoice<T>(slide: GenericMultipleChoiceSlide<T>): LintIssue | undefined {
	if (slide.answers.length === 0) return 'no_answers';
	if (slide.answers.every((a) => !a.correct)) return 'no_correct';
	if (slide.answers.some((a) => isBlank(a.content))) return 'empty_answer';
	if (hasDuplicates(slide.answers.flatMap((a) => a.content.Text ?? []))) return 'duplicate_answers';
	// The server counts bytes here, and starts no game past them
	if (byteLength(slide.title) > limits.fuiz.multipleChoice.maxTitleLength) return 'text_too_long';
	return undefined;
}

export function lintTypeAnswer<T>(slide: GenericTypeAnswer<T>): LintIssue | undefined {
	if (slide.answers.length === 0) return 'no_answers';
	if (slide.answers.some((a) => !a.text.trim())) return 'empty_answer';
	if (hasDuplicates(slide.answers.map((a) => a.text))) return 'duplicate_answers';
	return undefined;
}

export function lintOrder<T>(slide: GenericOrderSlide<T>): LintIssue | undefined {
	if (slide.answers.length === 0) return 'no_answers';
	if (slide.answers.some((a) => !a.text.trim())) return 'empty_answer';
	if (hasDuplicates(slide.answers.map((a) => a.text))) return 'duplicate_answers';
	return undefined;
}

export function lintPoll<T>(slide: GenericPollSlide<T>): LintIssue | undefined {
	if (slide.answers.length === 0) return 'no_answers';
	if (slide.answers.some((a) => isBlank(a.content))) return 'empty_answer';
	if (hasDuplicates(slide.answers.flatMap((a) => a.content.Text ?? []))) return 'duplicate_answers';
	const longest = Math.max(...slide.answers.map((a) => byteLength(a.content.Text ?? '')));
	if (longest > limits.fuiz.maxAnswerTextLength) return 'text_too_long';
	return undefined;
}

/** The lowest and highest value a slider can stop on that count as right, if there are any */
export function acceptedStops<T>(slide: GenericSliderSlide<T>): [number, number] | undefined {
	const { min, max, step } = slide.range;
	const tolerance = slide.tolerance ?? 0;
	// Tenths don't add up exactly
	const slack = 1e-9;
	const last = Math.floor((max - min) / step + slack);
	const from = Math.max(0, Math.ceil((slide.correct - tolerance - min) / step - slack));
	const to = Math.min(last, Math.floor((slide.correct + tolerance - min) / step + slack));
	return from <= to ? [min + from * step, min + to * step] : undefined;
}

export function lintSlider<T>(slide: GenericSliderSlide<T>): LintIssue | undefined {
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

export function lintScale<T>(slide: GenericScaleSlide<T>): LintIssue | undefined {
	if (slide.max <= slide.min) return 'empty_range';
	return undefined;
}

export function lintPin<T>(slide: GenericPinSlide<T>): LintIssue | undefined {
	// There is nothing to aim at, or even to look at, without an image.
	if (!slide.media) return 'no_media';
	// A target that encloses no area means nobody can ever be right.
	if (slide.correct_area && isDegenerateShape(slide.correct_area)) return 'no_target';
	return undefined;
}

export function lintFreeText<T>(slide: GenericFreeTextSlide<T>): LintIssue | undefined {
	// Not `no_answers`: the slide is fine, the budget just leaves nobody a turn.
	if (slide.max_entries < 1) return 'no_entries';
	return undefined;
}

export function lintBrainstorm<T>(slide: GenericBrainstormSlide<T>): LintIssue | undefined {
	if (slide.max_ideas_per_player < 1) return 'no_entries';
	return undefined;
}

export function lintInfoSlide<T>(slide: GenericInfoSlide<T>): LintIssue | undefined {
	// An info slide has no answers to be missing; what it can lack is anything
	// to show. Reusing `no_answers` here would tell the author to "Add answers"
	// on a slide that asks nothing.
	if (!slide.title.length && !slide.body?.length && !slide.media) return 'empty_slide';
	return undefined;
}

export function lintSlide<T>(slide: GenericSlide<T>): LintIssue | undefined {
	if ('MultipleChoice' in slide) return lintMultipleChoice(slide.MultipleChoice);
	if ('TypeAnswer' in slide) return lintTypeAnswer(slide.TypeAnswer);
	if ('Order' in slide) return lintOrder(slide.Order);
	if ('Poll' in slide) return lintPoll(slide.Poll);
	if ('Slider' in slide) return lintSlider(slide.Slider);
	if ('Scale' in slide) return lintScale(slide.Scale);
	if ('Pin' in slide) return lintPin(slide.Pin);
	if ('FreeText' in slide) return lintFreeText(slide.FreeText);
	if ('Brainstorm' in slide) return lintBrainstorm(slide.Brainstorm);
	if ('InfoSlide' in slide) return lintInfoSlide(slide.InfoSlide);
	return undefined;
}

/** An issue in a fuiz and the slide it is on (from 0) */
export type LintProblem = { issue: LintIssue; slide: number };

/** The issue on each slide that has one (its most serious), in slide order */
export function lintProblems<T>(config: GenericFuizConfig<T>): LintProblem[] {
	return config.slides.flatMap((slide, index) => {
		const issue = lintSlide(slide);
		return issue === undefined ? [] : [{ issue, slide: index }];
	});
}
