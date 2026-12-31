import { shownAnswer } from '$lib/answers';
import type { RecapEntry, RecapVerdict } from '$lib/feedback/recap/context';
import { formatSliderValue, isWithinTolerance } from '$lib/game/sliderFormat';
import {
	getMultipleAnswersReview,
	isMcqAnswerCorrect
} from '$lib/question-types/mcq/shared/correctness';
import { isDegenerateShape, isPinOnTarget } from '$lib/question-types/pin/shared/correctness';
import { isTypedAnswerCorrect } from '$lib/question-types/type-answer/shared';
import {
	getTitle,
	type IdlessFuizConfig,
	type IdlessMultipleChoiceSlide,
	type PinPoint
} from '$lib/types';
import type { State } from '.';

type Slide = IdlessFuizConfig['slides'][number];
type SlideState = Extract<State, { Slide: unknown }>['Slide'];

/** Whatever a question was answered with: a pick or several, words, an order, a number, a place. */
export type PracticeAnswer = number | number[] | string | string[] | PinPoint;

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

/** What a slide starts out as: straight to its answers, as there is nobody to wait for. */
export function asked(slide: Slide): SlideState | undefined {
	if ('MultipleChoice' in slide) {
		const { title, media, answers, answer_mode } = slide.MultipleChoice;
		return {
			MultipleChoice: 'AnswersAnnouncement',
			question: title,
			media,
			answers: answers.map(({ content }) => content),
			answer_mode
		};
	}
	if ('TypeAnswer' in slide) {
		const { title, media, case_sensitive } = slide.TypeAnswer;
		return {
			TypeAnswer: 'QuestionAnnouncement',
			question: title,
			media,
			case_sensitive,
			accept_answers: true
		};
	}
	if ('Order' in slide) {
		const { title, media, answers, axis_labels } = slide.Order;
		return {
			Order: 'AnswersAnnouncement',
			question: title,
			media,
			answers: mixedUp(answers),
			axis_labels
		};
	}
	if ('Slider' in slide) {
		const { title, media, range, unit } = slide.Slider;
		return {
			Slider: 'AnswersAnnouncement',
			question: title,
			media,
			range,
			unit: unit ?? undefined
		};
	}
	if ('Pin' in slide) {
		const { title, media } = slide.Pin;
		return {
			Pin: 'AnswersAnnouncement',
			question: title,
			media,
			scored: !isOpinion(slide)
		};
	}
	if ('Poll' in slide) {
		const { title, media, answers } = slide.Poll;
		return { Poll: 'AnswersAnnouncement', question: title, media, answers };
	}
	if ('Scale' in slide) {
		const { title, media, min, max, labels, style } = slide.Scale;
		return {
			Scale: 'AnswersAnnouncement',
			question: title,
			media,
			points: Array.from({ length: max - min + 1 }, (_, i) => min + i),
			labels,
			style
		};
	}
	if ('FreeText' in slide) {
		const { title, media, mode, max_entries, max_entry_length } = slide.FreeText;
		return {
			FreeText: 'AnswersAnnouncement',
			question: title,
			media,
			mode,
			max_entries,
			max_entry_length
		};
	}
	if ('Brainstorm' in slide) {
		// Only the ideas, as alone there are none of others to vote for
		const { title, media, max_ideas_per_player, max_idea_length } = slide.Brainstorm;
		return {
			Brainstorm: 'IdeasAnnouncement',
			question: title,
			media,
			max_ideas: max_ideas_per_player,
			max_idea_length
		};
	}
	if ('InfoSlide' in slide) {
		const { title, body, media } = slide.InfoSlide;
		return { InfoSlide: 'ContentAnnouncement', title, body: body ?? undefined, media };
	}
	return undefined;
}

const resultsOf = ({ answers }: IdlessMultipleChoiceSlide) =>
	answers.map(({ correct }) => ({ correct, count: 0 }));

/** The same slide with its answer given and the right one out. */
export function answeredWith(
	slide: Slide,
	before: SlideState,
	answer: PracticeAnswer
): SlideState | undefined {
	const known = { ...before, answered: answer };
	if ('MultipleChoice' in slide) {
		return {
			...known,
			MultipleChoice: 'AnswersResults',
			results: resultsOf(slide.MultipleChoice)
		} as SlideState;
	}
	if ('TypeAnswer' in slide) {
		const { answers } = slide.TypeAnswer;
		return { ...known, TypeAnswer: 'AnswersResults', answers } as SlideState;
	}
	if ('Order' in slide) {
		const shown = 'Order' in before ? before.answers : undefined;
		const { answers } = slide.Order;
		return { ...known, Order: 'AnswersResults', answers, shown } as SlideState;
	}
	if ('Slider' in slide) {
		const { correct, tolerance } = slide.Slider;
		return { ...known, Slider: 'AnswersResults', correct, tolerance } as SlideState;
	}
	if ('Pin' in slide) {
		const { correct_area } = slide.Pin;
		return { ...known, Pin: 'AnswersResults', correct_area } as SlideState;
	}
	return undefined;
}

function verdictOn(slide: Slide, answer: PracticeAnswer): RecapVerdict {
	if (isOpinion(slide)) return 'Recorded';
	const verdict = (correct: boolean) => (correct ? 'Correct' : 'Incorrect');
	if ('MultipleChoice' in slide) {
		const results = resultsOf(slide.MultipleChoice);
		const picked = answer as number | number[];
		if (isMcqAnswerCorrect(picked, results, slide.MultipleChoice.answer_mode)) return 'Correct';
		const { foundCount, wrongCount } = getMultipleAnswersReview(picked, results);
		return foundCount > wrongCount ? 'Partial' : 'Incorrect';
	}
	if ('TypeAnswer' in slide) {
		const { answers, case_sensitive } = slide.TypeAnswer;
		return verdict(isTypedAnswerCorrect(answer as string, answers, case_sensitive));
	}
	if ('Order' in slide) {
		const { answers } = slide.Order;
		return verdict(answers.every((item, i) => item === (answer as string[])[i]));
	}
	if ('Slider' in slide) {
		const { correct, tolerance, range } = slide.Slider;
		return verdict(isWithinTolerance(answer as number, correct, tolerance, range));
	}
	if ('Pin' in slide) {
		return verdict(isPinOnTarget(answer as PinPoint, slide.Pin.correct_area ?? undefined));
	}
	return 'Recorded';
}

/** The answer and the right one in words, as the server writes them in a game's recap. */
function inWords(
	slide: Slide,
	answer: PracticeAnswer
): Pick<RecapEntry, 'answer' | 'correct_answer'> {
	if ('MultipleChoice' in slide) {
		const { answers } = slide.MultipleChoice;
		const list = (picked: number[]) =>
			picked.flatMap((i) => (answers[i] ? shownAnswer(answers[i].content, i).text : [])).join(', ');
		return {
			answer: list([answer as number | number[]].flat().toSorted((a, b) => a - b)),
			correct_answer: list(answers.flatMap(({ correct }, i) => (correct ? [i] : [])))
		};
	}
	if ('TypeAnswer' in slide) {
		return { answer: answer as string, correct_answer: slide.TypeAnswer.answers.join(', ') };
	}
	if ('Order' in slide) {
		return {
			answer: (answer as string[]).join(' → '),
			correct_answer: slide.Order.answers.join(' → ')
		};
	}
	if ('Slider' in slide) {
		const { correct, tolerance, range, unit } = slide.Slider;
		const value = (number: number) => formatSliderValue(number, range, unit ?? undefined);
		return {
			answer: value(answer as number),
			correct_answer: value(correct) + (tolerance > 0 ? ` ± ${value(tolerance)}` : '')
		};
	}
	if ('Poll' in slide) {
		const picked = slide.Poll.answers.at(answer as number);
		return { answer: picked && shownAnswer(picked, answer as number).text };
	}
	if ('Scale' in slide) return { answer: String(answer) };
	if ('FreeText' in slide || 'Brainstorm' in slide) {
		return { answer: (answer as string[]).join(', ') };
	}
	return {};
}

/** Why the right answer of a slide is right, if that was written down. */
export function explanationOf(slide: Slide): string | undefined {
	const body = Object.values(slide)[0] as { explanation?: string | null };
	return body.explanation ?? undefined;
}

/** An answered question, for looking back at. */
export function practiceEntry(
	config: IdlessFuizConfig,
	index: number,
	answer: PracticeAnswer
): RecapEntry {
	const slide = config.slides[index];
	const explanation = explanationOf(slide);
	return {
		index,
		number: config.slides.slice(0, index + 1).filter((s) => !('InfoSlide' in s)).length,
		question: getTitle(slide),
		...inWords(slide, answer),
		...(explanation && { explanation }),
		...('MultipleChoice' in slide && {
			choices: slide.MultipleChoice.answers.map(({ content, correct }, i) => ({
				...shownAnswer(content, i),
				correct
			}))
		}),
		graded: !isOpinion(slide),
		verdict: verdictOn(slide, answer)
	};
}
