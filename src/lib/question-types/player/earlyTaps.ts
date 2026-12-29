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
		if (event.detail === 0 || performance.now() - shown > TOO_SOON_MS) return;
		event.preventDefault();
		event.stopPropagation();
	};
	answers.addEventListener('click', onclick, { capture: true });
	return () => answers.removeEventListener('click', onclick, { capture: true });
};
