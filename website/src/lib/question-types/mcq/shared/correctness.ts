export type McqAnswerStatus = 'found' | 'missed' | 'wrong' | 'avoided';

/** What a player who could pick several made of each choice. */
export const reviewOf = (picked: number[], choices: { correct: boolean }[]): McqAnswerStatus[] =>
	choices.map(({ correct }, index) => {
		if (picked.includes(index)) return correct ? 'found' : 'wrong';
		return correct ? 'missed' : 'avoided';
	});
