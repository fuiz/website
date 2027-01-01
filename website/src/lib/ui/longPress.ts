import type { Attachment } from 'svelte/attachments';

/** Sliding this far mid-press means the user is scrolling, not holding. */
const MOVE_TOLERANCE_PX = 10;
/** How long the finger must stay down. */
const DURATION_MS = 500;

/**
 * Fires `onlongpress` when a finger is held still on the node.
 *
 * Touch only, because a long mouse press is not a gesture anyone expects, and on desktop the
 * checkbox is already visible on hover. The press ends in a `click`, and on a link that
 * would navigate away from the selection the user just made, so the click is swallowed in
 * the capture phase; the platform's own long-press menu is suppressed for the same reason.
 */
export function longPress(onlongpress: () => void): Attachment<HTMLElement> {
	return (node) => {
		let timer: ReturnType<typeof setTimeout> | undefined;
		let fired = false;
		let startX = 0;
		let startY = 0;

		function cancel() {
			clearTimeout(timer);
			timer = undefined;
		}

		function onpointerdown(event: PointerEvent) {
			fired = false;
			if (event.pointerType !== 'touch') return;

			startX = event.clientX;
			startY = event.clientY;
			timer = setTimeout(() => {
				timer = undefined;
				fired = true;
				if ('vibrate' in navigator) navigator.vibrate(10);
				onlongpress();
			}, DURATION_MS);
		}

		function onpointermove(event: PointerEvent) {
			if (timer === undefined) return;
			if (Math.hypot(event.clientX - startX, event.clientY - startY) > MOVE_TOLERANCE_PX) cancel();
		}

		function onclick(event: MouseEvent) {
			if (!fired) return;
			fired = false;
			event.preventDefault();
			event.stopPropagation();
		}

		function oncontextmenu(event: Event) {
			if (timer !== undefined || fired) event.preventDefault();
		}

		const attached = new AbortController();
		const { signal } = attached;
		node.addEventListener('pointerdown', onpointerdown, { signal });
		node.addEventListener('pointermove', onpointermove, { signal });
		node.addEventListener('pointerup', cancel, { signal });
		node.addEventListener('pointercancel', cancel, { signal });
		node.addEventListener('pointerleave', cancel, { signal });
		node.addEventListener('click', onclick, { signal, capture: true });
		node.addEventListener('contextmenu', oncontextmenu, { signal });

		return () => {
			cancel();
			attached.abort();
		};
	};
}
