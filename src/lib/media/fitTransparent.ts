import type { Action } from 'svelte/action';

/**
 * For an image shown filling its frame (`object-fit: cover`): an image with transparency, a
 * cutout, logo or drawing, is scaled down to fit instead. It has no background of its own to
 * crop into, so filling the frame would cut into its subject; and it usually brings its own
 * empty margins, so it gets no padding on top. Opaque images keep filling the frame.
 */
export const fitTransparent: Action<HTMLImageElement> = (img) => {
	const apply = () => {
		img.style.objectFit = isTransparent(img) ? 'contain' : '';
	};
	if (img.complete && img.naturalWidth > 0) apply();
	img.addEventListener('load', apply);
	return {
		destroy: () => img.removeEventListener('load', apply)
	};
};

/** Results by image source, as an image is often shown in several places */
const seen = new Map<string, boolean>();

/** Side of the copy the pixels are read from: enough to tell a cutout from a photo */
const SAMPLE = 24;

/** Share of clearly see-through pixels that makes an image a cutout, not a photo with soft edges */
const MIN_SHARE = 0.02;

function isTransparent(img: HTMLImageElement): boolean {
	const src = img.currentSrc || img.src;
	const known = seen.get(src);
	if (known !== undefined) return known;
	const result = !cannotBeTransparent(src) && hasClearPixels(img);
	seen.set(src, result);
	return result;
}

/** JPEG has no transparency, so there is nothing to read */
function cannotBeTransparent(src: string): boolean {
	return /^data:image\/jpe?g[;,]/i.test(src) || /\.jpe?g(\?|#|$)/i.test(src);
}

function hasClearPixels(img: HTMLImageElement): boolean {
	try {
		const canvas = document.createElement('canvas');
		canvas.width = SAMPLE;
		canvas.height = SAMPLE;
		const context = canvas.getContext('2d', { willReadFrequently: true });
		if (!context) return false;
		context.drawImage(img, 0, 0, SAMPLE, SAMPLE);
		const { data } = context.getImageData(0, 0, SAMPLE, SAMPLE);
		let clear = 0;
		for (let i = 3; i < data.length; i += 4) if (data[i] < 230) clear++;
		return clear / (SAMPLE * SAMPLE) > MIN_SHARE;
	} catch {
		// an image from another site without CORS can't be read; it keeps filling the frame
		return false;
	}
}
