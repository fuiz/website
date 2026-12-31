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
		// On a French keyboard the row of digits types letters like é unless Shift is held.
		const digit = /^\d$/.test(key)
			? key
			: event.shiftKey
				? undefined
				: /^Digit(\d)$/.exec(event.code)?.[1];
		if (digit === undefined || event.ctrlKey || event.metaKey || event.altKey) return;
		if (target instanceof Element && target.closest('input, textarea, dialog')) return;
		if (answers.closest('[inert]') || document.querySelector('dialog[open]')) return;
		// Answers that stay pressed have a button to send them after them, which has no number.
		const pressed = answers.querySelectorAll<HTMLElement>('button[aria-pressed]');
		const buttons = [
			...(pressed.length > 0 ? pressed : answers.querySelectorAll<HTMLElement>('button'))
		];
		buttons[
			buttonFor(
				digit,
				buttons.map((button) => button.innerText.trim())
			)
		]?.focus();
	};
	window.addEventListener('keydown', onkeydown);
	return () => window.removeEventListener('keydown', onkeydown);
};
