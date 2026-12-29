import { untrack } from 'svelte';
import type { Attachment } from 'svelte/attachments';

/**
 * Calls back when a picture can't be loaded, also when that was already clear before the
 * page's scripts ran and `onerror` would have come too late.
 */
export function whenBroken(
	callback: (img: HTMLImageElement) => void
): Attachment<HTMLImageElement> {
	return (img) => {
		const report = () => untrack(() => callback(img));
		img.addEventListener('error', report);
		// Firefox gives a drawing without a size of its own no width either
		const isDrawing = /\.svg(\?|$)/i.test(img.currentSrc);
		if (img.complete && img.currentSrc && img.naturalWidth === 0 && !isDrawing) report();
		return () => img.removeEventListener('error', report);
	};
}
