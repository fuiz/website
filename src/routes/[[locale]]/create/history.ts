/** The states a document has been through, for undoing. Each one is a snapshot of all of it. */
export type Steps<T> = {
	readonly past: readonly T[];
	readonly current: T;
	readonly future: readonly T[];
};

/** Steps kept, enough for a long session without holding on to every picture in it. */
const LIMIT = 100;

/** Whether two plain values are the same, as told by what is in them. */
export function same(a: unknown, b: unknown): boolean {
	if (a === b) return true;
	if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
	const [left, right] = [a as Record<string, unknown>, b as Record<string, unknown>];
	const keys = Object.keys(left);
	return (
		keys.length === Object.keys(right).length && keys.every((key) => same(left[key], right[key]))
	);
}

export function begin<T>(current: T): Steps<T> {
	return { past: [], current, future: [] };
}

/** Takes note of a change. For the same state again it gives back the very same steps. */
export function record<T>(steps: Steps<T>, next: T): Steps<T> {
	if (same(next, steps.current)) return steps;
	return { past: [...steps.past.slice(1 - LIMIT), steps.current], current: next, future: [] };
}

export function undo<T>({ past, current, future }: Steps<T>): Steps<T> {
	if (past.length === 0) return { past, current, future };
	return {
		past: past.slice(0, -1),
		current: past[past.length - 1],
		future: [...future, current]
	};
}

export function redo<T>({ past, current, future }: Steps<T>): Steps<T> {
	if (future.length === 0) return { past, current, future };
	return {
		past: [...past, current],
		current: future[future.length - 1],
		future: future.slice(0, -1)
	};
}
