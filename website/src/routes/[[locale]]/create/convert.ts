import type { Answer } from '$lib/question-types/common/slideType';
import type { Body } from '$lib/question-types/common/types';
import { answersOf, giveAnswers, isScored } from '$lib/question-types/slides';
import { getQuestionType, type QuestionType, type Slide } from '$lib/types';

type SlideBody = { [T in QuestionType]: Body<T> }[QuestionType];

/** What is asked, whichever type of question asks it */
export const slideBody = (slide: Slide): SlideBody =>
	(slide as unknown as Record<QuestionType, SlideBody>)[getQuestionType(slide)];

/** Whether it is the stand-in for a question being dragged, in the list the drag library makes */
export const isDragged = (slide: Slide) => String(slide.id).startsWith('id:');

/** Gives a question the text, picture, times and points of another, where it has a place for them. */
function carryOver(slide: Slide, target: Slide): void {
	const from = slideBody(slide);
	const to = slideBody(target);
	to.title = from.title;
	to.media = from.media;
	if ('introduce_question' in from && 'introduce_question' in to) {
		to.introduce_question = from.introduce_question;
	}
	if ('time_limit' in from && 'time_limit' in to) to.time_limit = from.time_limit;
	// Opinions are worth nothing, which says nothing about what a right answer should be.
	if (isScored(slide) && isScored(target) && 'points_awarded' in from && 'points_awarded' in to) {
		to.points_awarded = from.points_awarded;
	}
	if (isScored(target) && 'explanation' in from) {
		(to as { explanation?: string | null }).explanation = from.explanation;
	}
}

/** What a question was as the types it had before, for going back to one of them. */
export type Forms = {
	readonly byKind: Map<string, Slide>;
	/** The answers it got from the last change of type */
	given: Answer[];
};

/** Whether the answers are those of before. Which of true and false is right says nothing of others. */
const sameAnswers = (a: Answer[], b: Answer[], kind: string) =>
	a.length === b.length &&
	a.every(
		({ text, correct, content }, i) =>
			text === b[i].text &&
			content?.Media === b[i].content?.Media &&
			(correct === b[i].correct || kind === 'true-false')
	);

/**
 * Changes the type of a question as `convertSlide` does. Going back to a type it had brings back
 * what the types in between had no place for, unless other answers were written since.
 * @param from the type it has, and `to` the one it gets, as keys of their templates
 */
export function changeSlide(
	slide: Slide,
	from: string,
	to: string,
	fresh: Slide,
	max: number,
	forms: Forms
): Slide {
	if (!sameAnswers(answersOf(slide), forms.given, from)) {
		for (const [kind, form] of forms.byKind) {
			if ('answers' in slideBody(form)) forms.byKind.delete(kind);
		}
	}
	forms.byKind.set(from, slide);
	const before = forms.byKind.get(to);
	if (before) carryOver(slide, before);
	const changed = before ?? convertSlide(slide, fresh, max);
	forms.given = answersOf(changed);
	return changed;
}

/**
 * Turns a question into another type, keeping what both have: its text and picture, and its
 * times, points and answers where there is a place for them.
 * @param fresh an empty question of the new type
 * @param max the answers it can have
 */
export function convertSlide(slide: Slide, fresh: Slide, max: number): Slide {
	carryOver(slide, fresh);

	const answers = answersOf(slide);
	if (answers.length > 0) {
		giveAnswers(fresh, answers, max, getQuestionType(slide) === getQuestionType(fresh));
	}
	return fresh;
}

/** Whether a slide has the times most questions have, so the others can follow it */
export function hasTimes(slide: Slide): boolean {
	return 'time_limit' in slideBody(slide);
}

/** The changes that give the other questions the times and points of this one */
function differences(slides: Slide[], source: Slide): (() => void)[] {
	const from = slideBody(source);
	if (!('time_limit' in from)) return [];
	return slides.flatMap((slide) => {
		const to = slideBody(slide);
		const changes: (() => void)[] = [];
		if (!('time_limit' in to)) return changes;
		if (to.time_limit !== from.time_limit) {
			changes.push(() => {
				to.time_limit = from.time_limit;
			});
		}
		if (to.introduce_question !== from.introduce_question) {
			changes.push(() => {
				to.introduce_question = from.introduce_question;
			});
		}
		if (isScored(source) && isScored(slide) && to.points_awarded !== from.points_awarded) {
			changes.push(() => {
				to.points_awarded = from.points_awarded;
			});
		}
		return changes;
	});
}

export function followsAll(slides: Slide[], source: Slide): boolean {
	return differences(slides, source).length === 0;
}

export function applyToAll(slides: Slide[], source: Slide): void {
	for (const change of differences(slides, source)) change();
}
