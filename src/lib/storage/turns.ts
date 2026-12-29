/** Runs what it is given at most `limit` at a time, in the order given. */
export function inTurns(limit: number) {
	let free = limit;
	const waiting: (() => void)[] = [];
	return async <T>(task: () => Promise<T>): Promise<T> => {
		if (free > 0) free--;
		else await new Promise<void>((resolve) => waiting.push(resolve));
		try {
			return await task();
		} finally {
			const next = waiting.shift();
			// The place goes straight to the next one, or somebody new could slip in between
			if (next) next();
			else free++;
		}
	};
}
