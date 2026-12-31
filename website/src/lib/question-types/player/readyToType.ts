import type { Attachment } from 'svelte/attachments';

const FIELDS = 'input[type="text"], textarea, input[type="range"], [role="application"]';

/**
 * Goes to the first field, slider or picture to answer on, so a player at a keyboard can type or
 * use the arrow keys right away.
 * Not on phones, where the on-screen keyboard would cover half of the question unasked.
 *
 * The game is `inert` while the connection is down, which takes the cursor out of the field,
 * so it is also put back once the connection is.
 */
export const readyToType: Attachment<HTMLElement> = (form) => {
	if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
		form.querySelector<HTMLElement>(FIELDS)?.focus({ preventScroll: true });
	}

	let interrupted: HTMLElement | undefined;
	const observer = new MutationObserver(() => {
		if (form.closest('[inert]')) {
			const active = document.activeElement;
			if (active instanceof HTMLElement && form.contains(active)) interrupted = active;
		} else {
			if (document.activeElement === document.body) interrupted?.focus({ preventScroll: true });
			interrupted = undefined;
		}
	});
	observer.observe(document.body, { subtree: true, attributeFilter: ['inert'] });
	return () => observer.disconnect();
};
