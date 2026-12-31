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

/** Changes every state, and leaves out those that are then the same as the one after or before. */
export function amend<T>({ past, current, future }: Steps<T>, change: (state: T) => T): Steps<T> {
	const now = change(current);
	const nearest = (states: readonly T[]) => {
		let last = now;
		const kept: T[] = [];
		for (const state of states.map(change).reverse()) {
			if (!same(state, last)) kept.unshift(state);
			last = state;
		}
		return kept;
	};
	return { past: nearest(past), current: now, future: nearest(future) };
}

type Item = { id: unknown };

/**
 * Which item to show once a list was brought to another state: the one that is different. The
 * `open` one stays when it was moved itself, or when many are different, as after they all got
 * the same times.
 */
export function whereChanged(before: Item[], after: Item[], open: number): number {
	const clamped = Math.max(0, Math.min(open, after.length - 1));
	const changed = after.flatMap((item, i) => (same(item, before[i]) ? [] : [i]));
	const ids = (items: Item[], without?: unknown) =>
		items.map(({ id }) => id).filter((id) => id !== without);
	const [was, now] = [ids(before), ids(after)];
	if (same(was, now)) return changed.length === 1 ? changed[0] : clamped;
	if (was.length === now.length) {
		const isMoved = (id: unknown) => same(ids(before, id), ids(after, id));
		const moved = [was[open], ...now].find((id) => now.includes(id) && isMoved(id));
		if (moved !== undefined) return now.indexOf(moved);
	}
	return changed[0] ?? clamped;
}
