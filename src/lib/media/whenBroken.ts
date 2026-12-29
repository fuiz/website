import type { Action } from 'svelte/action';

/**
 * Calls back when a picture can't be loaded, also when that was already clear before the
 * page's scripts ran and `onerror` would have come too late.
 */
export const whenBroken: Action<HTMLImageElement, () => void> = (img, callback) => {
	const report = () => callback();
	img.addEventListener('error', report);
	// Firefox gives a drawing without a size of its own no width either
	const isDrawing = /\.svg(\?|$)/i.test(img.currentSrc);
	if (img.complete && img.currentSrc && img.naturalWidth === 0 && !isDrawing) report();
	return { destroy: () => img.removeEventListener('error', report) };
};
