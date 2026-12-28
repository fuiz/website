import type { Attachment } from 'svelte/attachments';

const STEP = 0.05;
/** The smallest scale, and the smallest regular text (px), before giving up on fitting. */
const MIN_SCALE = 0.55;
const MIN_TEXT = 11;

/**
 * Shrinks a box's text until everything in it fits its height, by setting `--fit` (0 to 1)
 * for the box to scale its `font-size` with. Content too long to fit even at the smallest
 * readable size is left at full size, to be scrolled instead.
 *
 * The box needs a height of its own, not one that follows its content.
 */
export function shrinkToFit(): Attachment<HTMLElement> {
	return (box) => {
		const set = (scale: number) => box.style.setProperty('--fit', scale.toFixed(2));
		const fits = () => box.scrollHeight <= box.clientHeight + 1;

		function fit() {
			set(1);
			if (box.clientHeight === 0 || fits()) return;
			const floor = Math.max(MIN_SCALE, MIN_TEXT / parseFloat(getComputedStyle(box).fontSize));
			for (let scale = 1 - STEP; scale >= floor; scale -= STEP) {
				set(scale);
				if (fits()) return;
			}
			set(1);
		}

		fit();
		const resized = new ResizeObserver(fit);
		resized.observe(box);
		const changed = new MutationObserver(fit);
		changed.observe(box, { childList: true, characterData: true, subtree: true });
		let gone = false;
		document.fonts?.ready.then(() => gone || fit());

		return () => {
			gone = true;
			resized.disconnect();
			changed.disconnect();
		};
	};
}
