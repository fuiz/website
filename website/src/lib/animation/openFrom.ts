type Box = { left: number; top: number; width: number; height: number };

/** Where along one side of a box a point beside it is nearest, from the side's start */
const along = (point: number, start: number, length: number) =>
	Math.min(length, Math.max(0, point - start));

/** The point of a popover nearest to the middle of the button that opened it */
export function nearestPoint(popover: Box, button: Box) {
	return {
		x: along(button.left + button.width / 2, popover.left, popover.width),
		y: along(button.top + button.height / 2, popover.top, popover.height)
	};
}

/**
 * Where a popover goes beside its button, in browsers whose styles can't say so. `above` and
 * `centred` are what it would like; it takes another side where there is no room for that.
 */
export function besideButton(
	size: { width: number; height: number },
	button: Box,
	screen: { width: number; height: number },
	{ above = false, centred = false }: { above?: boolean; centred?: boolean } = {}
) {
	const bottom = button.top + button.height;
	const right = button.left + button.width;
	const roomAbove = button.top;
	const roomBelow = screen.height - bottom;
	const goesAbove = above
		? roomAbove >= size.height || roomAbove > roomBelow
		: roomBelow < size.height && roomAbove > roomBelow;
	const left = centred
		? button.left + (button.width - size.width) / 2
		: button.left + size.width <= screen.width
			? button.left
			: right - size.width;
	return {
		left: Math.max(0, Math.min(left, screen.width - size.width)),
		top: Math.max(
			0,
			Math.min(goesAbove ? roomAbove - size.height : bottom, screen.height - size.height)
		)
	};
}

const openers = new WeakMap<Element, Element>();

/** Says which button a popover shown from code belongs to. */
export function opensFrom(popover: Element, button: Element | undefined) {
	if (button) openers.set(popover, button);
	else openers.delete(popover);
}

/** Its size and corner as laid out: on screen it is still a little smaller */
function laidOut(popover: HTMLElement) {
	const { offsetWidth: width, offsetHeight: height } = popover;
	const seen = popover.getBoundingClientRect();
	const [x, y] = getComputedStyle(popover).transformOrigin.split(' ').map(Number.parseFloat);
	return {
		left: seen.left - x * (1 - seen.width / width),
		top: seen.top - y * (1 - seen.height / height),
		width,
		height
	};
}

function putBeside(popover: HTMLElement, button: Element) {
	const style = getComputedStyle(popover);
	const box = laidOut(popover);
	const [top, right, bottom, left] = [
		style.marginTop,
		style.marginRight,
		style.marginBottom,
		style.marginLeft
	].map((margin) => Number.parseFloat(margin) || 0);
	const isNote = popover.classList.contains('fuiz-popover');
	const to = besideButton(
		{ width: box.width + left + right, height: box.height + top + bottom },
		button.getBoundingClientRect(),
		{ width: document.documentElement.clientWidth, height: window.innerHeight },
		{
			above: popover.classList.contains('up') || (isNote && !popover.classList.contains('below')),
			centred: isNote
		}
	);
	// Moved by how far off it is, as in the oldest browsers it may not be placed from the
	// corner of the window
	const x = to.left + left - box.left;
	const y = to.top + top - box.top;
	if (Math.abs(x) < 0.5 && Math.abs(y) < 0.5) return;
	const own = popover.style;
	own.top = `${(Number.parseFloat(own.top) || 0) + y}px`;
	own.left = `${(Number.parseFloat(own.left) || 0) + x}px`;
}

/** Keeps a popover beside its button until it closes, also as the page scrolls under it. */
function keepBeside(popover: HTMLElement, button: Element) {
	popover.style.inset = '0 auto auto 0';
	const put = () => putBeside(popover, button);
	put();
	const resized = new ResizeObserver(put);
	resized.observe(popover);
	const stop = new AbortController();
	const { signal } = stop;
	window.addEventListener('scroll', put, { capture: true, passive: true, signal });
	window.addEventListener('resize', put, { signal });
	popover.addEventListener(
		'beforetoggle',
		() => {
			stop.abort();
			resized.disconnect();
		},
		{ signal }
	);
}

/**
 * Makes every popover on the page grow out of its button. Only once it is laid out is it known
 * which side of the button it had room on, so this measures it then, before it is first drawn.
 */
export function openPopoversFromTheirButtons() {
	// Safari learned it in version 26 and Firefox in 147; there every menu would open in the
	// corner of the window
	const placesItself = CSS.supports('position-area', 'bottom');
	const onbeforetoggle = (event: Event) => {
		const popover = event.target;
		const { newState, source } = event as ToggleEvent & { source?: Element | null };
		if (newState !== 'open' || !(popover instanceof HTMLElement) || !popover.popover) return;
		const id = CSS.escape(popover.id);
		const button =
			source ??
			openers.get(popover) ??
			(popover.id
				? document.querySelector(`[popovertarget="${id}"], [interestfor="${id}"]`)
				: undefined);
		popover.style.removeProperty('transform-origin');
		if (!button) return;
		requestAnimationFrame(() => {
			if (!popover.offsetWidth) return;
			if (!placesItself) keepBeside(popover, button);
			const { x, y } = nearestPoint(laidOut(popover), button.getBoundingClientRect());
			popover.style.transformOrigin = `${x}px ${y}px`;
		});
	};
	document.addEventListener('beforetoggle', onbeforetoggle, true);
	return () => document.removeEventListener('beforetoggle', onbeforetoggle, true);
}
