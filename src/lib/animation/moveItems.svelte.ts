import { tick } from 'svelte';
import { isGliding } from '$lib/tileTransition';

const MOVE_MS = 320;
const APPEAR_MS = 220;
/** How many times its own height an item can be seen to move up or down */
const FAR = 1.5;
const EASE = 'cubic-bezier(0.2, 0.7, 0.2, 1)';

type Place = { x: number; y: number; height: number };

const isStill = () =>
	document.hidden || isGliding() || matchMedia('(prefers-reduced-motion: reduce)').matches;

const running = new WeakMap<HTMLElement, Animation>();

function animate(item: HTMLElement, keyframes: PropertyIndexedKeyframes, duration: number) {
	running.set(item, item.animate(keyframes, { duration, easing: EASE }));
}

/** Where the items on the screen are, and those up to `beyond` screens above and below it */
function placesOf(root: HTMLElement, beyond: number): Map<HTMLElement, Place> {
	const room = innerHeight * beyond;
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- only for a moment, not kept
	const places = new Map<HTMLElement, Place>();
	for (const item of root.querySelectorAll<HTMLElement>('[data-fuiz]')) {
		const { left, top, bottom, width, height } = item.getBoundingClientRect();
		if (width > 0 && bottom > -room && top < innerHeight + room) {
			places.set(item, { x: left, y: top, height });
		}
	}
	return places;
}

/**
 * Whenever a list changes, by a search, a deletion or something new, the items that stay move to
 * their new place, new ones appear in theirs, and those that go are gone at once. Only for what
 * can be seen, as there may be hundreds. A next change carries on from where things have got to.
 *
 * Each item has a `data-fuiz` of its own. Call it while the component with the list is created.
 * `skipNext` is for a change that isn't news, like putting a list back as it was left.
 */
export function moveItems(
	list: () => unknown,
	root: () => HTMLElement | undefined
): { skipNext: () => void } {
	let last: unknown;
	let skip = false;

	$effect.pre(() => {
		const now = list();
		const isFirst = last === undefined;
		const isSame = now === last;
		last = now;
		if (isFirst || isSame) return;
		const grid = root();
		if (skip || !grid || isStill()) {
			skip = false;
			return;
		}
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- only for a moment, not kept
		const before = new Map<string | undefined, Place>();
		for (const [item, place] of placesOf(grid, 1)) before.set(item.dataset.fuiz, place);

		tick().then(() => {
			const within = root();
			if (!within) return;
			for (const item of within.querySelectorAll<HTMLElement>('[data-fuiz]')) {
				running.get(item)?.cancel();
				running.delete(item);
			}
			for (const [item, to] of placesOf(within, 0)) {
				const from = before.get(item.dataset.fuiz);
				if (!from) {
					animate(item, { opacity: [0, 1] }, APPEAR_MS);
				} else if (Math.abs(from.y - to.y) > FAR * to.height) {
					// From so far they would all cross each other, and leave the place empty meanwhile
					animate(item, { opacity: [0.4, 1] }, APPEAR_MS);
				} else if (Math.abs(from.x - to.x) >= 1 || Math.abs(from.y - to.y) >= 1) {
					animate(
						item,
						{ transform: [`translate(${from.x - to.x}px, ${from.y - to.y}px)`, 'none'] },
						MOVE_MS
					);
				}
			}
		});
	});

	return {
		skipNext: () => {
			skip = true;
		}
	};
}
