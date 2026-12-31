import { shownAnswer } from '$lib/answers';
import type { Answer, Asked, Outcome, SlideView, Task } from '$lib/client';
import type { RecapEntry, RecapVerdict } from '$lib/feedback/recap/context';
import { formatSliderValue, isWithinTolerance } from '$lib/game/sliderFormat';
import {
	getMultipleAnswersReview,
	isMcqAnswerCorrect
} from '$lib/question-types/mcq/shared/correctness';
import { symbolsFrom } from '$lib/question-types/order/shared/symbolsFrom';
import { isDegenerateShape, isPinOnTarget } from '$lib/question-types/pin/shared/correctness';
import { isTypedAnswerCorrect } from '$lib/question-types/type-answer/shared';
import { DEFAULT_ANSWER_MODE, getMedia, getTitle, type IdlessFuizConfig } from '$lib/types';

type Slide = IdlessFuizConfig['slides'][number];

/**
 * Whether answering a question is all there is to it, with nothing that can be got right: a
 * poll, a scale, ideas, or a pin that may go anywhere.
 */
export function isOpinion(slide: Slide): boolean {
	return (
		'Poll' in slide ||
		'Scale' in slide ||
		'FreeText' in slide ||
		'Brainstorm' in slide ||
		('Pin' in slide && !slide.Pin.correct_area)
	);
}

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

/** Whether there is a question to answer, and not only something to read. */
export const canPractice = (config: IdlessFuizConfig): boolean =>
	config.slides.some((slide) => isPlayable(slide) && !('InfoSlide' in slide));

/** Which slides to go through, by their place in the quiz. */
export const practiceRun = (config: IdlessFuizConfig): number[] =>
	config.slides.flatMap((slide, index) => (isPlayable(slide) ? [index] : []));

/** In another order than the right one, unless there is only one. */
export function mixedUp(items: string[], random: () => number = Math.random): string[] {
	const mixed = [...items];
	for (let i = mixed.length - 1; i > 0; i--) {
		const j = Math.floor(random() * (i + 1));
		[mixed[i], mixed[j]] = [mixed[j], mixed[i]];
	}
	const isRight = mixed.every((item, i) => item === items[i]);
	return isRight ? [...mixed.slice(1), ...mixed.slice(0, 1)] : mixed;
}

const askedBy = (slide: Slide): Asked => ({
	question: getTitle(slide),
	media: getMedia(slide) ?? null
});

/** What a slide starts out as: straight to its answers, as there is nobody to wait for. */
export function asked(slide: Slide): SlideView {
	if ('InfoSlide' in slide) {
		const { title, body, media } = slide.InfoSlide;
		return { phase: 'Info', title, body: body ?? null, media: media ?? null };
	}
	return { phase: 'Open', asked: askedBy(slide), answered_count: 0, task: taskOf(slide) };
}

function taskOf(slide: Exclude<Slide, { InfoSlide: unknown }>): Task {
	if ('MultipleChoice' in slide) {
		const { answers, answer_mode = DEFAULT_ANSWER_MODE } = slide.MultipleChoice;
		return {
			kind: 'MultipleChoice',
			choices: answers.map(({ content }) => content),
			answer_mode,
			given: null
		};
	}
	if ('TypeAnswer' in slide) return { kind: 'TypeAnswer', given: null };
	if ('Order' in slide) {
		const { answers, axis_labels } = slide.Order;
		return {
			kind: 'Order',
			items: mixedUp(answers),
			axis_labels: { from: axis_labels.from ?? null, to: axis_labels.to ?? null },
			given: null
		};
	}
	if ('Slider' in slide) {
		const { range, unit } = slide.Slider;
		return { kind: 'Slider', range, unit: unit ?? null, given: null };
	}
	if ('Pin' in slide) return { kind: 'Pin', given: null };
	if ('Poll' in slide) return { kind: 'Poll', choices: slide.Poll.answers, given: null };
	if ('Scale' in slide) {
		const { min, max, labels, style } = slide.Scale;
		return {
			kind: 'Scale',
			points: Array.from({ length: max - min + 1 }, (_, i) => min + i),
			labels: { low: labels.low ?? null, mid: labels.mid ?? null, high: labels.high ?? null },
			style,
			given: null
		};
	}
	if ('FreeText' in slide) {
		const { mode, max_entries, max_entry_length } = slide.FreeText;
		return { kind: 'FreeText', mode, max_entries, max_entry_length, given: null };
	}
	// Only the ideas, as alone there are none of others to vote for
	const { max_ideas_per_player, max_idea_length } = slide.Brainstorm;
	return {
		kind: 'Ideas',
		ideas: [],
		max_ideas: max_ideas_per_player,
		max_idea_length,
		given: null
	};
}

/**
 * The same slide with its answer given and the right one out. `shown` is how it was asked. There
 * is nothing of the sort for an opinion.
 */
export function answeredWith(
	slide: Slide,
	shown: SlideView,
	answer: Answer
): SlideView | undefined {
	const outcome = outcomeOf(slide, shown, answer);
	return (
		outcome && {
			phase: 'Results',
			asked: askedBy(slide),
			outcome,
			explanation: explanationOf(slide) ?? null
		}
	);
}

/** Nobody else has answered, and the player isn't told how others did anyway. */
function outcomeOf(slide: Slide, shown: SlideView, answer: Answer): Outcome | undefined {
	if ('MultipleChoice' in slide) {
		const { answers, answer_mode = DEFAULT_ANSWER_MODE } = slide.MultipleChoice;
		return {
			kind: 'MultipleChoice',
			choices: answers.map(({ content, correct }) => ({ content, correct, count: 0 })),
			answer_mode,
			answered_count: null,
			given: picksIn(answer)
		};
	}
	if ('TypeAnswer' in slide && 'Text' in answer) {
		const { answers, case_sensitive } = slide.TypeAnswer;
		return { kind: 'TypeAnswer', answers, case_sensitive, results: [], given: answer.Text };
	}
	if ('Order' in slide && 'Texts' in answer) {
		const { answers } = slide.Order;
		const task = shown.phase === 'Open' && shown.task.kind === 'Order' ? shown.task : undefined;
		return {
			kind: 'Order',
			items: answers,
			shown: task?.items ?? answers,
			axis_labels: task?.axis_labels ?? { from: null, to: null },
			results: [0, 0],
			given: answer.Texts
		};
	}
	if ('Slider' in slide && 'Number' in answer) {
		const { range, unit, correct, tolerance } = slide.Slider;
		return {
			kind: 'Slider',
			range,
			unit: unit ?? null,
			correct,
			tolerance,
			results: { distribution: [], average: null, correct_count: 0, total_count: 0 },
			given: answer.Number
		};
	}
	if ('Pin' in slide && slide.Pin.correct_area && 'Point' in answer) {
		const { correct_area } = slide.Pin;
		return { kind: 'Pin', correct_area, results: null, given: answer.Point };
	}
	return undefined;
}

/** The choices an answer names. */
function picksIn(answer: Answer): number[] {
	if ('Pick' in answer) return [answer.Pick];
	return 'Picks' in answer ? answer.Picks : [];
}

function verdictOn(slide: Slide, answer: Answer): RecapVerdict {
	if (isOpinion(slide)) return 'Recorded';
	const verdict = (correct: boolean) => (correct ? 'Correct' : 'Incorrect');
	if ('MultipleChoice' in slide) {
		const { answers, answer_mode = DEFAULT_ANSWER_MODE } = slide.MultipleChoice;
		const picked = picksIn(answer);
		if (isMcqAnswerCorrect(picked, answers, answer_mode)) return 'Correct';
		const { foundCount, wrongCount } = getMultipleAnswersReview(picked, answers);
		return foundCount > wrongCount ? 'Partial' : 'Incorrect';
	}
	if ('TypeAnswer' in slide && 'Text' in answer) {
		const { answers, case_sensitive } = slide.TypeAnswer;
		return verdict(isTypedAnswerCorrect(answer.Text, answers, case_sensitive));
	}
	if ('Order' in slide && 'Texts' in answer) {
		return verdict(slide.Order.answers.every((item, i) => item === answer.Texts[i]));
	}
	if ('Slider' in slide && 'Number' in answer) {
		const { correct, tolerance, range } = slide.Slider;
		return verdict(isWithinTolerance(answer.Number, correct, tolerance, range));
	}
	if ('Pin' in slide && 'Point' in answer) {
		return verdict(isPinOnTarget(answer.Point, slide.Pin.correct_area ?? null));
	}
	return 'Recorded';
}

/** The answer and the right one in words, as the server writes them in a game's recap. */
function inWords(slide: Slide, answer: Answer): Pick<RecapEntry, 'answer' | 'correct_answer'> {
	if ('MultipleChoice' in slide) {
		const { answers } = slide.MultipleChoice;
		const list = (picked: number[]) =>
			picked.flatMap((i) => (answers[i] ? shownAnswer(answers[i].content, i).text : [])).join(', ');
		return {
			answer: list(picksIn(answer).toSorted((a, b) => a - b)),
			correct_answer: list(answers.flatMap(({ correct }, i) => (correct ? [i] : [])))
		};
	}
	if ('TypeAnswer' in slide && 'Text' in answer) {
		return { answer: answer.Text, correct_answer: slide.TypeAnswer.answers.join(', ') };
	}
	if ('Order' in slide && 'Texts' in answer) {
		return { answer: answer.Texts.join(' → '), correct_answer: slide.Order.answers.join(' → ') };
	}
	if ('Slider' in slide && 'Number' in answer) {
		const { correct, tolerance, range, unit } = slide.Slider;
		const value = (number: number) => formatSliderValue(number, range, unit);
		return {
			answer: value(answer.Number),
			correct_answer: value(correct) + (tolerance > 0 ? ` ± ${value(tolerance)}` : '')
		};
	}
	return { answer: opinionInWords(slide, answer), correct_answer: null };
}

function opinionInWords(slide: Slide, answer: Answer): string | null {
	if ('Poll' in slide && 'Pick' in answer) {
		const picked = slide.Poll.answers.at(answer.Pick);
		return picked ? shownAnswer(picked, answer.Pick).text : null;
	}
	if ('Number' in answer) return String(answer.Number);
	return 'Texts' in answer ? answer.Texts.join(', ') : null;
}

/** Why the right answer of a slide is right, if that was written down. */
export function explanationOf(slide: Slide): string | undefined {
	const body = Object.values(slide)[0] as { explanation?: string | null };
	return body.explanation ?? undefined;
}

/** An answered question, for looking back at. `shown` is how it was asked. */
export function practiceEntry(
	config: IdlessFuizConfig,
	index: number,
	shown: SlideView,
	answer: Answer
): RecapEntry {
	const slide = config.slides[index];
	const task = shown.phase === 'Open' ? shown.task : undefined;
	return {
		index,
		number: config.slides.slice(0, index + 1).filter((s) => !('InfoSlide' in s)).length,
		question: getTitle(slide),
		...inWords(slide, answer),
		explanation: explanationOf(slide),
		choices:
			'MultipleChoice' in slide
				? slide.MultipleChoice.answers.map(({ content, correct }, i) => ({
						...shownAnswer(content, i),
						correct
					}))
				: null,
		symbols:
			'Order' in slide && task?.kind === 'Order'
				? symbolsFrom(task.items, slide.Order.answers)
				: null,
		graded: !isOpinion(slide),
		verdict: verdictOn(slide, answer),
		points: null
	};
}
