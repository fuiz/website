const EASE = 'cubic-bezier(0.2, 0.7, 0.2, 1)';
const OUT_MS = 300;
const BACK_MS = 200;

type Box = { x: number; y: number; width: number };

/** Where a picture is seen, without the empty room beside it. The point is its middle. */
function seen(picture: HTMLImageElement): Box | undefined {
	const box = picture.getBoundingClientRect();
	if (!box.width || !box.height || !picture.naturalWidth) return undefined;
	return {
		x: box.left + box.width / 2,
		y: box.top + box.height / 2,
		width: Math.min(box.width, (box.height * picture.naturalWidth) / picture.naturalHeight)
	};
}

const isStill = () => document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The transform that puts a picture where another box is */
function putAt(picture: HTMLImageElement, box: Box): string | undefined {
	const own = seen(picture);
	if (!own) return undefined;
	return `translate(${box.x - own.x}px, ${box.y - own.y}px) scale(${box.width / own.width})`;
}

/** Grows an enlarged picture, just shown, out of the small one. */
export function enlarge(large: HTMLImageElement, small: HTMLImageElement | null | undefined) {
	const from = small && seen(small);
	const start = from && putAt(large, from);
	if (isStill() || !start) {
		large.animate({ opacity: [0, 1] }, { duration: 150 });
		return;
	}
	large.animate({ transform: [start, 'none'] }, { duration: OUT_MS, easing: EASE });
}

/**
 * Takes an enlarged picture back to the small one, from wherever it has got to, and says when
 * it is there.
 */
export async function putBack(
	large: HTMLImageElement | undefined,
	small: HTMLImageElement | null | undefined
) {
	if (!large || !small || isStill()) return;
	const now = seen(large);
	for (const running of large.getAnimations()) running.cancel();
	const to = seen(small);
	const from = now && putAt(large, now);
	const end = to && putAt(large, to);
	if (!from || !end) return;
	const back = large.animate(
		{ transform: [from, end] },
		// Held there until its dialog is gone, which may be a frame later
		{ duration: BACK_MS, easing: EASE, fill: 'forwards' }
	);
	await back.finished.catch(() => {});
	setTimeout(() => back.cancel(), 100);
}
