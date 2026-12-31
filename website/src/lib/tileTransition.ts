import { onMount, tick } from 'svelte';
import { beforeNavigate, onNavigate } from '$app/navigation';
import { type Shared, shared } from '$lib/animation/sharedParts';

/** Someone who has waited longer than this for the page wants it at once */
const PATIENCE_MS = 700;

/** The tile last clicked, as the same fuiz can be in more than one place on a page */
let clicked: HTMLElement | undefined;

const isOnScreen = (element: Element) => {
	const { top, bottom, height } = element.getBoundingClientRect();
	return height > 0 && bottom > 0 && top < innerHeight;
};

/** The tile for this fuiz: the one clicked if it is, otherwise the first on screen */
function tileFor(id: string): HTMLElement | undefined {
	if (clicked?.isConnected && clicked.dataset.fuiz === id && isOnScreen(clicked)) return clicked;
	return [...document.querySelectorAll<HTMLElement>('[data-fuiz]')].find(
		(tile) => tile.dataset.fuiz === id && isOnScreen(tile)
	);
}

/** Where a part is seen on the page as it is now: in the tile there, or by itself */
function partOf({ tile }: Shared, part: string): HTMLElement | undefined {
	const within = tile === undefined ? undefined : tileFor(tile);
	return [
		...(within ?? document).querySelectorAll<HTMLElement>(`[data-transition="${part}"]`)
	].find((element) => isOnScreen(element) && (within || !element.closest('[data-fuiz]')));
}

let endLast: (() => void) | undefined;

/** Whether things are on their way from the last page, so that nothing else should move yet */
export const isGliding = () => endLast !== undefined;

/**
 * Between pages about the same thing, its picture and title glide from where they were to where
 * they are: from a tile to the fuiz's page, on to its editor, and back. The rest is simply the
 * new page, from the first frame. What pages share is in `sharedParts`.
 *
 * Call it once, in the layout around all pages. The picture and the title are marked with
 * `data-transition="cover"` and `data-transition="title"`, and the tile they are in on a list
 * with `data-fuiz` set to its page's `[id]`.
 */
export function glideBetweenPages() {
	onMount(() => {
		// While things glide the browser keeps presses from the page, so one ends it at once,
		// and then still counts for what is under it
		let missed = false;
		const onpointerdown = () => {
			missed = isGliding();
			endLast?.();
		};
		const onclick = (event: MouseEvent) => {
			const tile = (event.target as Element | null)?.closest<HTMLElement>('[data-fuiz]');
			if (tile) clicked = tile;
			if (!missed || event.target !== document.documentElement) return;
			missed = false;
			const meant = document
				.elementFromPoint(event.clientX, event.clientY)
				?.closest<HTMLElement>('a, button, input, textarea, label');
			meant?.focus({ preventScroll: true });
			meant?.click();
		};
		document.addEventListener('pointerdown', onpointerdown, true);
		document.addEventListener('click', onclick, true);
		return () => {
			document.removeEventListener('pointerdown', onpointerdown, true);
			document.removeEventListener('click', onclick, true);
		};
	});

	let asked = 0;
	beforeNavigate(() => {
		asked = performance.now();
	});

	onNavigate((navigation) => {
		// One still under way gives way to this one
		endLast?.();
		if (
			!document.startViewTransition ||
			document.hidden ||
			performance.now() - asked > PATIENCE_MS ||
			matchMedia('(prefers-reduced-motion: reduce)').matches
		) {
			return;
		}
		const visit = (target: typeof navigation.from) => ({
			route: target?.route.id ?? null,
			id: target?.params?.id
		});
		const both = shared(visit(navigation.from), visit(navigation.to));
		if (!both) return;
		const before = both.parts.flatMap((part) => {
			const element = partOf(both, part);
			return element ? [{ part, element }] : [];
		});
		if (before.length === 0) return;

		const named: HTMLElement[] = [];
		const name = (element: HTMLElement, part: string) => {
			element.style.setProperty('view-transition-name', `fuiz-${part}`);
			named.push(element);
		};
		const forget = () => {
			for (const element of named.splice(0)) element.style.removeProperty('view-transition-name');
		};

		return new Promise<void>((resolve) => {
			for (const { part, element } of before) name(element, part);
			document.documentElement.dataset.gliding = '';
			const transition = document.startViewTransition(async () => {
				resolve();
				await navigation.complete;
				// the list may put tiles back just after the navigation completes, as the
				// library does with what "load more" had fetched
				await tick();
				await tick();
				if (endLast !== end) return;
				// The same element can still be there, when a page only changes in part
				forget();
				const after = before.flatMap(({ part }) => {
					const element = partOf(both, part);
					return element ? [{ part, element }] : [];
				});
				if (after.length === 0) transition.skipTransition();
				for (const { part, element } of after) name(element, part);
			});
			const end = () => {
				if (endLast !== end) return;
				endLast = undefined;
				forget();
				delete document.documentElement.dataset.gliding;
				transition.skipTransition();
			};
			endLast = end;
			transition.ready.catch(() => {});
			transition.updateCallbackDone.catch(() => {});
			transition.finished.catch(() => {}).finally(end);
		});
	});
}
