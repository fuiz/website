/** Where along one side of a box a point beside it is nearest, from the side's start */
const along = (point: number, start: number, length: number) =>
	Math.min(length, Math.max(0, point - start));

/** The point of a popover nearest to the middle of the button that opened it */
export function nearestPoint(
	popover: { left: number; top: number; width: number; height: number },
	button: { left: number; top: number; width: number; height: number }
) {
	return {
		x: along(button.left + button.width / 2, popover.left, popover.width),
		y: along(button.top + button.height / 2, popover.top, popover.height)
	};
}

/**
 * Makes every popover on the page grow out of its button. Only once it is laid out is it known
 * which side of the button it had room on, so this measures it then, before it is first drawn.
 */
export function openPopoversFromTheirButtons() {
	const onbeforetoggle = (event: Event) => {
		const popover = event.target;
		const { newState, source } = event as ToggleEvent & { source?: Element | null };
		if (newState !== 'open' || !(popover instanceof HTMLElement) || !popover.popover) return;
		const button =
			source ?? document.querySelector(`[popovertarget="${CSS.escape(popover.id)}"]`) ?? undefined;
		popover.style.removeProperty('transform-origin');
		if (!button) return;
		requestAnimationFrame(() => {
			// Its size and place as laid out: on screen it is still a little smaller
			const { offsetWidth: width, offsetHeight: height } = popover;
			const seen = popover.getBoundingClientRect();
			if (!seen.width) return;
			const { x, y } = nearestPoint(
				{
					left: seen.left + (seen.width - width) / 2,
					top: seen.top + (seen.height - height) / 2,
					width,
					height
				},
				button.getBoundingClientRect()
			);
			popover.style.transformOrigin = `${x}px ${y}px`;
		});
	};
	document.addEventListener('beforetoggle', onbeforetoggle, true);
	return () => document.removeEventListener('beforetoggle', onbeforetoggle, true);
}
