import { tick } from 'svelte';
import type { AnimationConfig } from 'svelte/animate';
import { cubicOut } from 'svelte/easing';
import type { TransitionConfig } from 'svelte/transition';

/** How long things take to get to their new place, to appear and to leave */
const MOVE_MS = 320;
const APPEAR_MS = 200;
const LEAVE_MS = 120;

export const isStill = () =>
	document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches;

const isRtl = (element: Element) => getComputedStyle(element).direction === 'rtl';

/** How far something has moved, told by where its text starts, as it can also change width */
function shift(from: DOMRect, to: DOMRect, rtl: boolean) {
	return { x: rtl ? from.right - to.right : from.left - to.left, y: from.top - to.top };
}

const isSeen = ({ left, right, top, bottom }: DOMRect) =>
	right > 0 && left < innerWidth && bottom > 0 && top < innerHeight;

/**
 * Takes an item of a list to its new place, for `animate:`. Unlike Svelte's `flip` it doesn't
 * stretch the text of one that changes size, and leaves those out of sight alone.
 */
export function glide(
	node: Element,
	{ from, to }: { from: DOMRect; to: DOMRect },
	{ duration = MOVE_MS }: { duration?: number } = {}
): AnimationConfig {
	const { x, y } = shift(from, to, isRtl(node));
	// One being dragged is wherever the pointer is
	if (node.hasAttribute('data-dragging')) return { duration: 0 };
	if (isStill() || (!isSeen(from) && !isSeen(to)) || (Math.abs(x) < 1 && Math.abs(y) < 1)) {
		return { duration: 0 };
	}
	return {
		duration,
		easing: cubicOut,
		css: (_, u) => `transform: translate(${x * u}px, ${y * u}px);`
	};
}

/** For what is new. It fades in where it is, as it may be typed into already. */
export function appear(_node: Element): TransitionConfig {
	return { duration: isStill() ? 0 : APPEAR_MS, easing: cubicOut, css: (t) => `opacity: ${t};` };
}

/** For what goes: quicker than it came, and below what takes its place */
export function vanish(_node: Element): TransitionConfig {
	return {
		duration: isStill() ? 0 : LEAVE_MS,
		css: (t) => `opacity: ${t}; z-index: -1;`
	};
}

/** For a copy, which comes out from under the original right before it in the list */
export function comeOut(node: Element): TransitionConfig {
	const original = node.previousElementSibling;
	if (!original || isStill()) return { duration: 0 };
	const { x, y } = shift(
		original.getBoundingClientRect(),
		node.getBoundingClientRect(),
		isRtl(node)
	);
	return {
		duration: MOVE_MS,
		easing: cubicOut,
		css: (_, u) => `transform: translate(${x * u}px, ${y * u}px); z-index: -1;`
	};
}

const running = new WeakMap<Element, Animation>();

/** Takes elements from where they are now to where the change about to be made puts them. */
export async function glideOver(elements: Iterable<HTMLElement>, arrange?: () => void) {
	if (isStill()) {
		await tick();
		arrange?.();
		return;
	}
	const before = [...elements].map((element) => ({
		element,
		from: element.getBoundingClientRect()
	}));
	await tick();
	arrange?.();
	// All of them first, as those still on their way seem to be elsewhere, and what is in them too
	for (const { element } of before) running.get(element)?.cancel();
	for (const { element, from } of before) {
		// What wasn't shown before didn't come from anywhere
		if (!element.isConnected || from.width === 0) continue;
		const { x, y } = shift(from, element.getBoundingClientRect(), isRtl(element));
		if (Math.abs(x) < 1 && Math.abs(y) < 1) continue;
		running.set(
			element,
			element.animate(
				{ transform: [`translate(${x}px, ${y}px)`, 'none'] },
				{ duration: MOVE_MS, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' }
			)
		);
	}
}
