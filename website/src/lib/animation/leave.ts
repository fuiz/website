/** Matches `--leave` in the root layout. */
const LEAVE_MS = 120;

/**
 * A screen giving way to the next: it fades off the top of it, so the two never stand one
 * below the other and there is no empty moment in between. Use as `out:leave|global`, on what
 * lies over the page while it is `inert`, as it is then until it is gone or needed again. And
 * not `when` the next screen has something to tap, which it would cover.
 */
export function leave(_node: HTMLElement, { when = () => true }: { when?: () => boolean } = {}) {
	// In a hidden tab the fade would wait, and cover the game on coming back.
	if (!when() || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) {
		return { duration: 0 };
	}
	return { duration: LEAVE_MS, css: (t: number) => `opacity: ${t};` };
}
