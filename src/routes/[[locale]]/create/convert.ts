import { answerText, isBlank } from '$lib/answers';
import { isTrueFalse } from '$lib/question-types/trueFalse';
import type { Slide, TextOrMedia } from '$lib/types';
import { newId } from '$lib/typing';

/** The key of the template a slide could have been made from */
export function slideKind(slide: Slide, trueFalse: readonly (readonly [string, string])[]): string {
	if ('MultipleChoice' in slide) {
		const texts = slide.MultipleChoice.answers.map(({ content }) => content.Text ?? '');
		return isTrueFalse(texts, trueFalse) ? 'true-false' : 'quiz';
	}
	if ('TypeAnswer' in slide) return 'type-answer';
	if ('Slider' in slide) return 'slider';
	if ('Pin' in slide) return slide.Pin.correct_area ? 'pin-answer' : 'drop-pin';
	if ('Order' in slide) return 'puzzle';
	if ('Poll' in slide) return 'poll';
	if ('Scale' in slide) return slide.Scale.style === 'Nps' ? 'nps' : 'scale';
	if ('FreeText' in slide) {
		return slide.FreeText.mode === 'OpenEnded' ? 'open-ended' : 'word-cloud';
	}
	return 'Brainstorm' in slide ? 'brainstorm' : 'info-slide';
}

type Answer = { text: string; correct: boolean; content?: TextOrMedia };

/** The answers written so far, and whether each is a right one */
function answersOf(slide: Slide): Answer[] {
	let answers: Answer[] = [];
	if ('MultipleChoice' in slide) {
		answers = slide.MultipleChoice.answers.map(({ content, correct }) => ({
			text: answerText(content),
			correct,
			content
		}));
	} else if ('TypeAnswer' in slide) {
		answers = slide.TypeAnswer.answers.map(({ text }) => ({ text, correct: true }));
	} else if ('Order' in slide) {
		answers = slide.Order.answers.map(({ text }) => ({ text, correct: false }));
	} else if ('Poll' in slide) {
		answers = slide.Poll.answers.map(({ content }) => ({
			text: answerText(content),
			correct: false,
			content
		}));
	}
	return answers.filter(({ text, content }) => text.trim() || content?.Media);
}

/** What is asked, whichever type of question asks it */
export function slideBody(slide: Slide) {
	if ('MultipleChoice' in slide) return slide.MultipleChoice;
	if ('TypeAnswer' in slide) return slide.TypeAnswer;
	if ('Order' in slide) return slide.Order;
	if ('Slider' in slide) return slide.Slider;
	if ('Poll' in slide) return slide.Poll;
	if ('Scale' in slide) return slide.Scale;
	if ('Pin' in slide) return slide.Pin;
	if ('FreeText' in slide) return slide.FreeText;
	if ('Brainstorm' in slide) return slide.Brainstorm;
	return slide.InfoSlide;
}

/** Whether it is the stand-in for a question being dragged, in the list the drag library makes */
export const isDragged = (slide: Slide) => String(slide.id).startsWith('id:');

/** The name of its type in a stored quiz */
export function slideVariant(slide: Slide): string | undefined {
	const body = slideBody(slide);
	return Object.entries(slide).find(([, value]) => value === body)?.[0];
}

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
	if (answers.length === 0) return fresh;
	// There is nothing to choose from, or to put in order, with only one
	const blank: Answer = { text: '', correct: false };
	const choices = [
		...answers.slice(0, max),
		...Array<Answer>(Math.max(0, 2 - answers.length)).fill(blank)
	];
	if ('MultipleChoice' in fresh) {
		// True or false brings its own answers
		if (fresh.MultipleChoice.answers.some(({ content }) => !isBlank(content))) return fresh;
		fresh.MultipleChoice.answers = choices.map(({ text, correct, content = { Text: text } }) => ({
			content,
			correct,
			id: newId()
		}));
		// Only true or false gets here from the same type: room for the choices it lacked
		if ('MultipleChoice' in slide && choices.length < max) {
			fresh.MultipleChoice.answers.push({ content: { Text: '' }, correct: false, id: newId() });
		}
	} else if ('Poll' in fresh) {
		fresh.Poll.answers = choices.map(({ text, content = { Text: text } }) => ({
			content,
			id: newId()
		}));
	} else if ('Order' in fresh) {
		fresh.Order.answers = choices.map(({ text }) => ({ text, id: newId() }));
	} else if ('TypeAnswer' in fresh) {
		const right = answers.filter(({ correct }) => correct);
		// Every answer listed there is accepted
		fresh.TypeAnswer.answers = (right.length ? right : answers)
			.slice(0, max)
			.map(({ text }) => ({ text, id: newId() }));
	}
	return fresh;
}

/** Whether there is a right answer, and so points to give */
export function isScored(slide: Slide): boolean {
	return (
		'MultipleChoice' in slide ||
		'TypeAnswer' in slide ||
		'Order' in slide ||
		'Slider' in slide ||
		('Pin' in slide && !!slide.Pin.correct_area)
	);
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
