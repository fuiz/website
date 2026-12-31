import type { AnswerMode } from '$lib/types';

/** Whether each choice is right. */
type Choices = { correct: boolean }[];

export function isMcqAnswerCorrect(
	picked: number[] | null,
	choices: Choices,
	answerMode: AnswerMode
): boolean {
	if (picked === null) return false;
	if (answerMode === 'SingleAnswer') return choices[picked[0]]?.correct ?? false;
	return choices.every(({ correct }, index) => correct === picked.includes(index));
}

export type McqAnswerStatus = 'found' | 'missed' | 'wrong' | 'avoided';

export type MultipleAnswersReview = {
	statuses: McqAnswerStatus[];
	foundCount: number;
	missedCount: number;
	wrongCount: number;
	totalCorrect: number;
	isPerfect: boolean;
};

/**
 * Classifies every answer of a multiple-answers question into one of four states,
 * so the player can see what they found, missed, and wrongly picked.
 */
export function getMultipleAnswersReview(
	picked: number[],
	choices: Choices
): MultipleAnswersReview {
	const statuses: McqAnswerStatus[] = choices.map(({ correct }, index) => {
		if (picked.includes(index)) return correct ? 'found' : 'wrong';
		return correct ? 'missed' : 'avoided';
	});

	const count = (status: McqAnswerStatus) => statuses.filter((s) => s === status).length;
	const foundCount = count('found');
	const missedCount = count('missed');
	const wrongCount = count('wrong');

	return {
		statuses,
		foundCount,
		missedCount,
		wrongCount,
		totalCorrect: foundCount + missedCount,
		isPerfect: missedCount === 0 && wrongCount === 0
	};
}
