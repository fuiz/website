import type { Attachment } from 'svelte/attachments';
import { isInCodeBlock } from '$lib/text/markup';
import { fitBytes, oneLine } from '$lib/text/typing';

type Field = HTMLInputElement | HTMLTextAreaElement;

function fitField(field: Field, maxBytes: number) {
	const caret = field.selectionStart ?? field.value.length;
	const fitting = fitBytes(field.value, maxBytes, caret);
	if (fitting === field.value) return;
	const at = Math.max(0, caret - (field.value.length - fitting.length));
	field.value = fitting;
	field.setSelectionRange(at, at);
}

/**
 * Keeps a field within the bytes the game server takes. A word being composed, as in Chinese,
 * can finish first: changing the text under it would break it off.
 */
export function fitting(maxBytes = Number.POSITIVE_INFINITY): Attachment<Field> {
	return (field) => {
		const input = (event: Event) => {
			if (!(event instanceof InputEvent && event.isComposing)) fitField(field, maxBytes);
		};
		const composed = () => {
			const before = field.value;
			fitField(field, maxBytes);
			if (field.value !== before) field.dispatchEvent(new Event('input', { bubbles: true }));
		};
		// Before whoever takes the text from the field
		field.addEventListener('input', input, { capture: true });
		field.addEventListener('compositionend', composed);
		return () => {
			field.removeEventListener('input', input, { capture: true });
			field.removeEventListener('compositionend', composed);
		};
	};
}

/** On one line, but for code that is meant to have several, and only where that is shown as such */
const joined = (field: Field, text: string) =>
	field.dataset.rich
		? text
				.split(/(```[\s\S]*?(?:```|$))/)
				.map((part, i) => (i % 2 ? part : oneLine(part)))
				.join('')
		: oneLine(text);

/**
 * Keeps a textarea, there so that long text wraps, to a single line: Enter adds none, and
 * lines pasted into it are joined. With `maxBytes`, what is added past them goes again.
 */
export function oneLineField(
	onvalue: (value: string) => void,
	maxBytes = Number.POSITIVE_INFINITY
): Attachment<HTMLTextAreaElement> {
	return (field) => {
		const unfit = fitting(maxBytes)(field);
		const beforeInput = (event: InputEvent) => {
			if (field.dataset.rich && isInCodeBlock(field.value, field.selectionStart)) return;
			if (event.inputType === 'insertLineBreak' || event.inputType === 'insertParagraph') {
				event.preventDefault();
			}
		};
		const input = () => {
			if (/[\r\n]/.test(field.value)) {
				const caret = joined(field, field.value.slice(0, field.selectionStart)).length;
				const kept = joined(field, field.value);
				if (kept !== field.value) field.value = kept;
				field.setSelectionRange(caret, caret);
			}
			onvalue(field.value);
		};
		field.addEventListener('beforeinput', beforeInput);
		field.addEventListener('input', input);
		return () => {
			unfit?.();
			field.removeEventListener('beforeinput', beforeInput);
			field.removeEventListener('input', input);
		};
	};
}
