import type { AfterNavigate } from '@sveltejs/kit';

/** Where somebody was in a list of tiles: what they searched for, and the tile they opened */
export type ListPlace = {
	term: string;
	scrollY: number;
	/** Its `data-fuiz`, when it was opened with the keyboard */
	opened?: string;
};

/** For the snapshot of a page with such a list, so that going back to it finds it as it was. */
export function captureList(term: string): ListPlace {
	const focused = document.activeElement;
	const opened = focused?.matches(':focus-visible')
		? focused.closest<HTMLElement>('[data-fuiz]')?.dataset.fuiz
		: undefined;
	return { term, scrollY: window.scrollY, opened };
}

/**
 * For once what was searched for is shown again. The page was scrolled before that, among all
 * there are, and the keyboard goes on from the tile that was opened, not from the top.
 */
export function returnTo({ term, scrollY, opened }: ListPlace) {
	if (term) window.scrollTo(window.scrollX, scrollY);
	if (opened === undefined) return;
	const tile = [...document.querySelectorAll<HTMLElement>('[data-fuiz]')].find(
		({ dataset }) => dataset.fuiz === opened
	);
	const link = tile?.matches('a') ? tile : tile?.querySelector<HTMLElement>('a');
	link?.focus({ preventScroll: true });
}

/**
 * Whether the page before this one in the browser's history is `list`, a route. Not so when
 * somebody went on to the list from here, and then back.
 */
export function openedFrom(list: string, navigation: AfterNavigate): boolean {
	const wentBack = navigation.type === 'popstate' && navigation.delta < 0;
	return navigation.from?.route.id === list && !wentBack;
}
