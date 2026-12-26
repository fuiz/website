import { onMount, tick } from 'svelte';
import { onNavigate } from '$app/navigation';

/** The tile last clicked, as the same fuiz can be in more than one place on a page */
let clicked: HTMLElement | undefined;

/** The tile for this fuiz: the one clicked if it is, otherwise the first on screen */
function tileFor(id: string): HTMLElement | undefined {
	if (clicked?.isConnected && clicked.dataset.fuiz === id) return clicked;
	const tiles = [...document.querySelectorAll<HTMLElement>('[data-fuiz]')].filter(
		(tile) => tile.dataset.fuiz === id
	);
	return (
		tiles.find((tile) => {
			const { top, bottom } = tile.getBoundingClientRect();
			return bottom > 0 && top < innerHeight;
		}) ?? tiles[0]
	);
}

/** Gives a tile's picture and title the names its page's cover and title carry */
function nameTile(tile: HTMLElement | undefined, on: boolean) {
	for (const [part, name] of [
		['cover', 'fuiz-cover'],
		['title', 'fuiz-title']
	]) {
		const element = tile?.querySelector<HTMLElement>(`[data-transition="${part}"]`);
		if (on) element?.style.setProperty('view-transition-name', name);
		else element?.style.removeProperty('view-transition-name');
	}
}

/**
 * Opening a fuiz from a list of tiles, and going back, glides the tile's picture and title
 * into the fuiz page's cover and title while the rest of the page crossfades.
 *
 * Call it while a component that stays mounted on the list, the fuiz page or both is
 * created. A tile is an element with `data-fuiz` set to the fuiz page's `[id]`, holding
 * elements marked `data-transition="cover"` and `data-transition="title"`; the fuiz page
 * gives its own `view-transition-name: fuiz-cover` and `fuiz-title`.
 */
export function glideTiles(listing: string, page: string) {
	onMount(() => {
		const onclick = (event: MouseEvent) => {
			const tile = (event.target as Element | null)?.closest<HTMLElement>('[data-fuiz]');
			if (tile) clicked = tile;
		};
		document.addEventListener('click', onclick, true);
		return () => document.removeEventListener('click', onclick, true);
	});

	onNavigate((navigation) => {
		const from = navigation.from?.route.id;
		const to = navigation.to?.route.id;
		const opening = from === listing && to === page;
		const closing = from === page && to === listing;
		if (
			!(opening || closing) ||
			!document.startViewTransition ||
			matchMedia('(prefers-reduced-motion: reduce)').matches
		) {
			return;
		}
		const id = (opening ? navigation.to : navigation.from)?.params?.id;
		if (!id) return;

		return new Promise<void>((resolve) => {
			let tile = opening ? tileFor(id) : undefined;
			nameTile(tile, true);
			const transition = document.startViewTransition(async () => {
				resolve();
				await navigation.complete;
				if (closing) {
					// the list may put tiles back just after the navigation completes, as the
					// library does with what "load more" had fetched
					await tick();
					await tick();
					tile = tileFor(id);
					nameTile(tile, true);
				}
			});
			transition.finished.catch(() => {}).finally(() => nameTile(tile, false));
		});
	});
}
