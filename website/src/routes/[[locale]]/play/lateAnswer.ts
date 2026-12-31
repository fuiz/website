import type {
	AnswerResult,
	BrainstormResults,
	PollResults,
	ScaleResults,
	SliderRange,
	SliderResults
} from '$lib/types';
import type { State } from '.';

/**
 * Whether the results show that nobody gave this answer, not even the player it is from: it
 * came in after the time was up. The server doesn't say so, and only some slides give it away.
 */
function isLate(slide: Record<string, unknown>): boolean {
	const { answered, results } = slide;
	if (results === undefined || results === null) return false;
	if ('Brainstorm' in slide) {
		if (!Array.isArray(answered)) return false;
		const { ideas } = results as BrainstormResults;
		const board = (slide.ideas ?? []) as string[];
		return answered.some((picked) => {
			const same = ideas.filter(({ text }) => text === board[picked]);
			return same.length > 0 && same.every(({ votes }) => votes === 0);
		});
	}
	if (answered === undefined) return false;
	if ('MultipleChoice' in slide) {
		const picks = [answered].flat() as number[];
		return picks.some((pick) => (results as AnswerResult[])[pick]?.count === 0);
	}
	if ('Poll' in slide) return (results as PollResults).counts[answered as number] === 0;
	if ('Scale' in slide) {
		const at = ((slide.points ?? []) as number[]).indexOf(answered as number);
		return (results as ScaleResults).counts[at] === 0;
	}
	if ('Slider' in slide) {
		const { distribution } = results as SliderResults;
		const { step } = slide.range as SliderRange;
		// The server puts what it gets on the nearest step.
		return !distribution.some(({ value }) => Math.abs(value - (answered as number)) <= step * 0.51);
	}
	if ('Order' in slide) {
		const [right, wrong] = results as [number, number];
		const order = (slide.answers ?? []) as string[];
		const matches = order.every((item, index) => item === (answered as string[])[index]);
		return (matches ? right : wrong) === 0;
	}
	return false;
}

/**
 * Takes an answer that was never counted off the results, so the phone doesn't say it was
 * right when no points came of it.
 */
export function withoutLateAnswer(state: State): State {
	if (!('Slide' in state)) return state;
	const slide = state.Slide as Record<string, unknown>;
	const [phase] = Object.values(slide);
	if (phase !== 'AnswersResults' || !isLate(slide)) return state;
	return { ...state, Slide: { ...slide, answered: undefined } as typeof state.Slide };
}
