import type { Attachment } from 'svelte/attachments';

const STEP = 0.05;
/** The smallest scale, and the smallest regular text (px), before giving up on fitting. */
const MIN_SCALE = 0.55;
const MIN_TEXT = 11;

/**
 * Shrinks a box's text until everything in it fits its height, by setting `--fit` (0 to 1)
 * for the box to scale its `font-size` with. Content too long to fit even at the smallest
 * readable size is left at full size, or at the `tooLong` scale, to be scrolled instead.
 *
 * `smallest` is the size of the smallest text there is to read in it, in em of the box: where all
 * of it is larger than regular, it can shrink further before it is unreadable.
 *
 * The box needs a height of its own, not one that follows its content.
 */
export function shrinkToFit(
	minScale = MIN_SCALE,
	tooLong = 1,
	smallest = 1
): Attachment<HTMLElement> {
	return (box) => {
		const set = (scale: number) => box.style.setProperty('--fit', scale.toFixed(2));
		const fits = (slack = 0) => box.scrollHeight <= box.clientHeight + slack;

		function fit() {
			// On its way to its place, a thing seems to need more room than it does
			const moving = box
				.getAnimations({ subtree: true })
				.filter(
					(animation) => !(animation instanceof CSSAnimation || animation instanceof CSSTransition)
				)
				.map((animation) => ({ animation, effect: animation.effect }));
			for (const { animation } of moving) animation.effect = null;
			measure();
			for (const { animation, effect } of moving) animation.effect = effect;
		}

		function measure() {
			set(1);
			if (box.clientHeight === 0 || fits()) return;
			const floor = Math.max(
				minScale / smallest,
				MIN_TEXT / (parseFloat(getComputedStyle(box).fontSize) * smallest)
			);
			// A pixel over can be mere rounding, but it does bring up a scroll bar, so it's only
			// let through when no size fits exactly.
			for (const slack of [0, 1]) {
				for (let scale = 1; scale >= floor; scale -= STEP) {
					set(scale);
					if (fits(slack)) return;
				}
			}
			set(tooLong);
		}

		fit();
		const resized = new ResizeObserver(fit);
		resized.observe(box);
		// A clock ticks every second but keeps its size; fitting again would only move whoever
		// has scrolled down.
		const isClock = ({ target }: MutationRecord) =>
			(target instanceof Element ? target : target.parentElement)?.closest('[role="timer"]');
		const changed = new MutationObserver((records) => {
			if (!records.every(isClock)) fit();
		});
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
