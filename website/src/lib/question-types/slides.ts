import {
	type GenericFuizConfig,
	type GenericIdlessSlide,
	type GenericSlide,
	getQuestionType,
	type IdlessFuizConfig,
	type QuestionType,
	type Slide
} from '$lib/types';
import { brainstorm } from './brainstorm/slide';
import type { LintIssue } from './common/lint';
import type { Answer, SlideType } from './common/slideType';
import { freeText } from './free-text/slide';
import { infoSlide } from './info-slide/slide';
import { multipleChoice } from './multiple-choice/slide';
import { order } from './order/slide';
import { pin } from './pin/slide';
import { poll } from './poll/slide';
import { scale } from './scale/slide';
import { slider } from './slider/slide';
import { typeAnswer } from './type-answer/slide';

/** What there is to know of each type of question, for pages that draw none of them */
const slideTypes: { [T in QuestionType]: SlideType<T> } = {
	MultipleChoice: multipleChoice,
	TypeAnswer: typeAnswer,
	Slider: slider,
	Pin: pin,
	Order: order,
	Poll: poll,
	Scale: scale,
	FreeText: freeText,
	Brainstorm: brainstorm,
	InfoSlide: infoSlide
};

/**
 * A slide's type and what is in the slide. They fit each other, but as TypeScript can't see that,
 * they are `any` here, and only what is below uses them.
 */
function open<T>(slide: GenericSlide<T> | GenericIdlessSlide<T>): [SlideType<any>, any] {
	const kind = getQuestionType(slide);
	return [slideTypes[kind], (slide as any)[kind]];
}

/** The name of a slide's type, as the create sidebar shows it */
export function slideTypeLabel<T>(slide: GenericSlide<T>): string {
	const [type, body] = open(slide);
	return type.label(body);
}

/** The key of the template a slide could have been made from */
export function slideKind(slide: Slide): string {
	const [type, body] = open(slide);
	return type.template(body);
}

/** Whether there is a right answer, and so points to give */
export function isScored<T>(slide: GenericSlide<T> | GenericIdlessSlide<T>): boolean {
	const [type, body] = open(slide);
	return type.isScored(body);
}

/** The answers written so far, and whether each is a right one */
export function answersOf(slide: Slide): Answer[] {
	const [type, body] = open(slide);
	const answers = type.answers?.read(body) ?? [];
	return answers.filter(({ text, content }) => text.trim() || content?.Media);
}

/** Gives a new question the answers of another, if it has a place for them. */
export function giveAnswers(slide: Slide, answers: Answer[], max: number, isSameType: boolean) {
	const [type, body] = open(slide);
	type.answers?.write(body, answers, max, isSameType);
}

/** How many answers it can have */
export const maxAnswers = (slide: Slide): number => open(slide)[0].answers?.max ?? 0;

export function lintSlide<T>(slide: GenericSlide<T>): LintIssue | undefined {
	const [type, body] = open(slide);
	return type.lint(body);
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

/**
 * Whether there is a question to answer, and not only something to read. The client leaves out the
 * same slides, but pages offer practice before that is there.
 */
export function canPractice(config: IdlessFuizConfig): boolean {
	return config.slides.some((slide) => {
		const [type, body] = open(slide);
		return !('InfoSlide' in slide) && (type.isPlayable?.(body) ?? true);
	});
}
