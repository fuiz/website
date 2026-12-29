import type { Attachment } from 'svelte/attachments';

/** Which button a number key stands for, or -1: the one that says so, or else that many along. */
export function buttonFor(digit: string, names: readonly string[]): number {
	// Anything with single digits on it, like a scale, is picked by those and not by place.
	if (names.some((name) => /^\d$/.test(name))) {
		const exact = names.indexOf(digit);
		return exact === -1 && digit === '0' ? names.indexOf('10') : exact;
	}
	return Number(digit) > names.length ? -1 : Number(digit) - 1;
}

/**
 * Lets the number keys go to an answer. They only move the focus, and Enter sends: a stray key
 * can't be taken back.
 */
export const numberKeys: Attachment<HTMLElement> = (answers) => {
	const onkeydown = (event: KeyboardEvent) => {
		const { key, target } = event;
		if (!/^\d$/.test(key) || event.ctrlKey || event.metaKey || event.altKey) return;
		if (target instanceof Element && target.closest('input, textarea, dialog')) return;
		if (answers.closest('[inert]') || document.querySelector('dialog[open]')) return;
		const buttons = [...answers.querySelectorAll<HTMLElement>('button')];
		buttons[
			buttonFor(
				key,
				buttons.map((button) => button.innerText.trim())
			)
		]?.focus();
	};
	window.addEventListener('keydown', onkeydown);
	return () => window.removeEventListener('keydown', onkeydown);
};
