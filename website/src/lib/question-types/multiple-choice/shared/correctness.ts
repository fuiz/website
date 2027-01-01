export type ChoiceReview = 'found' | 'missed' | 'wrong' | 'avoided';

/** What a player who could pick several made of each choice. */
export const reviewOf = (picked: number[], choices: { correct: boolean }[]): ChoiceReview[] =>
	choices.map(({ correct }, index) => {
		if (picked.includes(index)) return correct ? 'found' : 'wrong';
		return correct ? 'missed' : 'avoided';
	});
