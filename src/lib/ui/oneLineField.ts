import type { Attachment } from 'svelte/attachments';
import { fitBytes, oneLine } from '$lib/typing';

/** Keeps a field within the bytes the game server takes. A word being composed can finish first. */
export function fitField(field: HTMLInputElement | HTMLTextAreaElement, maxBytes: number) {
	const caret = field.selectionStart ?? field.value.length;
	const fitting = fitBytes(field.value, maxBytes, caret);
	if (fitting === field.value) return;
	const at = Math.max(0, caret - (field.value.length - fitting.length));
	field.value = fitting;
	field.setSelectionRange(at, at);
}

/**
 * Keeps a textarea, there so that long text wraps, to a single line: Enter adds none, and
 * lines pasted into it are joined. With `maxBytes`, what is added past them goes again.
 */
export function oneLineField(
	onvalue: (value: string) => void,
	maxBytes = Number.POSITIVE_INFINITY
): Attachment<HTMLTextAreaElement> {
	return (field) => {
		const beforeInput = (event: InputEvent) => {
			if (event.inputType === 'insertLineBreak' || event.inputType === 'insertParagraph') {
				event.preventDefault();
			}
		};
		const input = () => {
			if (/[\r\n]/.test(field.value)) {
				const caret = oneLine(field.value.slice(0, field.selectionStart)).length;
				field.value = oneLine(field.value);
				field.setSelectionRange(caret, caret);
			}
			fitField(field, maxBytes);
			onvalue(field.value);
		};
		field.addEventListener('beforeinput', beforeInput);
		field.addEventListener('input', input);
		return () => {
			field.removeEventListener('beforeinput', beforeInput);
			field.removeEventListener('input', input);
		};
	};
}
