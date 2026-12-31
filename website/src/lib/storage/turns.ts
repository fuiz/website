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

/** Runs what it is given for the same key one after the other, in the order given. */
export function inOrder() {
	const last = new Map<string, Promise<unknown>>();
	return async <T>(key: string, task: () => Promise<T>): Promise<T> => {
		const run = (last.get(key) ?? Promise.resolve()).then(task);
		// How it went is for whoever asked, not for the next one
		const settled = run.catch(() => {});
		last.set(key, settled);
		try {
			return await run;
		} finally {
			if (last.get(key) === settled) last.delete(key);
		}
	};
}
