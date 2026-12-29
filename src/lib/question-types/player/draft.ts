import { getContext } from 'svelte';
import { remembered } from '$lib/remembered';

/** An answer still being put together, and the question it is for. */
export type Draft = {
	code: string;
	/** Who it was in the game, as a shared phone passes from one player to the next. */
	player: string | undefined;
	index: number;
	question: string;
	phase: string;
	value: unknown;
};

const KEY = 'answer_draft';

/** The value kept for this very question, or `undefined` when what was kept is for another. */
export function draftFor(kept: string | null, slide: Omit<Draft, 'value'>): unknown {
	try {
		const draft: Draft | null = JSON.parse(kept ?? 'null');
		const same =
			draft?.code === slide.code &&
			draft.player === slide.player &&
			draft.index === slide.index &&
			draft.question === slide.question &&
			draft.phase === slide.phase;
		return same ? draft.value : undefined;
	} catch {
		return undefined;
	}
}

/**
 * Keeps an answer that hasn't been sent through anything that starts the page over: changing the
 * language, a refresh, a phone that dropped the tab from memory. It is also what a player gets
 * back when the connection was lost as they sent it. Call it while a component is set up.
 */
export function keepDraft(phase: string, question: string) {
	const code = getContext<(() => string) | undefined>('gameCode')?.();
	const index = getContext<(() => number | undefined) | undefined>('slideIndex')?.();
	const slide =
		code === undefined || index === undefined
			? undefined
			: { code, player: remembered.get(code + '_play'), index, question, phase };

	return {
		read(): unknown {
			if (slide === undefined) return undefined;
			try {
				return draftFor(sessionStorage.getItem(KEY), slide);
			} catch {
				return undefined;
			}
		},
		write(value: unknown) {
			if (slide === undefined) return;
			try {
				sessionStorage.setItem(KEY, JSON.stringify({ ...slide, value }));
			} catch {
				// Storage is blocked or full; the game goes on without
			}
		}
	};
}

/** The texts in a kept value, no more than `max` of them. */
export function draftTexts(value: unknown, max: number): string[] | undefined {
	if (!Array.isArray(value) || value.length === 0) return undefined;
	return value.every((text) => typeof text === 'string') ? value.slice(0, max) : undefined;
}

/** The picks in a kept value that `count` choices still have. */
export function draftPicks(value: unknown, count: number): number[] {
	if (!Array.isArray(value)) return [];
	return value.filter((pick) => Number.isInteger(pick) && pick >= 0 && pick < count);
}

/** A kept order as positions in `length` items, unless it isn't one of exactly those. */
export function draftOrder(value: unknown, length: number): number[] | undefined {
	const order = draftPicks(value, length);
	return order.length === length && new Set(order).size === length ? order : undefined;
}
