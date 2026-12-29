/**
 * The symbol each answer, now in the right order, had while players were sorting them, by its
 * place back then. Someone looking for "the green one" finds it under the same symbol.
 */
export function symbolsFrom(shown: string[] | undefined, answers: string[]): number[] {
	const left: (string | undefined)[] = [...(shown ?? [])];
	const symbols = answers.map((answer) => {
		const index = left.indexOf(answer);
		if (index !== -1) left[index] = undefined;
		return index;
	});
	return symbols.includes(-1) ? answers.map((_, index) => index) : symbols;
}
