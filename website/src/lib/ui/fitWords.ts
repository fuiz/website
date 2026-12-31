import type { Attachment } from 'svelte/attachments';

/** Below this it is better to break the word than to shrink it further. */
const MIN_FIT = 0.8;

/** Shorter words fit wherever this is used. */
const LONG_WORD = /[^\s-]{11}/u;

/**
 * Sets `--fit` (0 to 1), for a box to scale its `font-size` with, when a word is just too long
 * for a line and the browser can't hyphenate it: it would leave a letter or two alone on the
 * next line.
 */
export const fitWords: Attachment<HTMLElement> = (box) => {
	function fit() {
		box.style.removeProperty('--fit');
		if (!LONG_WORD.test(box.textContent ?? '')) return;
		// The box normally breaks words anywhere, which would hide that one is too long.
		box.style.overflowWrap = 'normal';
		const scale = box.clientWidth / box.scrollWidth;
		box.style.removeProperty('overflow-wrap');
		if (scale < 1 && scale >= MIN_FIT) {
			box.style.setProperty('--fit', (Math.floor(scale * 100) / 100).toString());
		}
	}

	let width = -1;
	const resized = new ResizeObserver(() => {
		if (box.clientWidth === width) return;
		width = box.clientWidth;
		fit();
	});
	resized.observe(box);
	const changed = new MutationObserver(fit);
	changed.observe(box, { characterData: true, childList: true, subtree: true });
	let gone = false;
	document.fonts?.ready.then(() => gone || fit());

	return () => {
		gone = true;
		resized.disconnect();
		changed.disconnect();
	};
};
