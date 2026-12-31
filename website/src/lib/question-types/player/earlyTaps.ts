import type { Attachment } from 'svelte/attachments';

/** Quicker than anyone can see the answers, let alone choose one. */
const TOO_SOON_MS = 250;

/**
 * Drops a tap that lands just as the answers come up, for answers that one tap sends: it was
 * meant for what was there before, like the picture, and there is no taking it back.
 */
export const ignoreEarlyTaps: Attachment<HTMLElement> = (answers) => {
	const shown = performance.now();
	const onclick = (event: MouseEvent) => {
		// A press from the keyboard has no count.
		if (event.detail === 0 || event.timeStamp - shown > TOO_SOON_MS) return;
		event.preventDefault();
		event.stopPropagation();
	};
	answers.addEventListener('click', onclick, { capture: true });
	return () => answers.removeEventListener('click', onclick, { capture: true });
};

/** Quicker than anyone takes something back on purpose. */
const TWICE_MS = 300;

/**
 * Takes two quick taps on a button for one, where the second would undo the first, or do the same
 * to whatever has come into its place.
 */
export const ignoreDoubleTaps: Attachment<HTMLElement> = (root) => {
	let last: { button: Element; at: number } | undefined;
	const onclick = (event: MouseEvent) => {
		// A press from the keyboard has no count.
		if (event.detail === 0 || !(event.target instanceof Element)) return;
		const button = event.target.closest('button');
		if (!button) return;
		if (last?.button === button && event.timeStamp - last.at < TWICE_MS) {
			event.preventDefault();
			event.stopPropagation();
			return;
		}
		last = { button, at: event.timeStamp };
	};
	root.addEventListener('click', onclick, { capture: true });
	return () => root.removeEventListener('click', onclick, { capture: true });
};
