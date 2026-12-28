export async function bring(
	input: URL | RequestInfo,
	init?: RequestInit
): Promise<Response | undefined> {
	try {
		return await fetch(input, init);
	} catch {
		return undefined;
	}
}

export function toSorted<T>(array: Array<T>, compare: (a: T, b: T) => number): Array<T> {
	return array.slice().sort(compare);
}

export function zip<T, U>(a: Array<T>, b: Array<U>): Array<[T, U]> {
	if (a.length < b.length) {
		return a.map((v, i) => [v, b[i]]);
	}
	return b.map((v, i) => [a[i], v]);
}

export function isNotUndefined<T>(a?: T): a is T {
	return a !== undefined;
}

export function isNotNull<T>(a: T | null): a is T {
	return a !== null;
}

/** Runs `f` once calls have stopped for `ms`. `flush` runs what is waiting at once. */
export function debounce(f: () => void, ms: number): { (): void; flush: () => void } {
	let timer: ReturnType<typeof setTimeout> | undefined;
	const run = () => {
		timer = undefined;
		f();
	};
	const debounced = () => {
		clearTimeout(timer);
		timer = setTimeout(run, ms);
	};
	debounced.flush = () => {
		if (timer === undefined) return;
		clearTimeout(timer);
		run();
	};
	return debounced;
}

/** Keeps a title in its own direction inside a sentence that may run the other way. */
export const isolate = (text: string): string => `\u2068${text}\u2069`;
