import type { Attachment } from 'svelte/attachments';
import { oneLine } from '$lib/typing';

/**
 * Keeps a textarea, there so that long text wraps, to a single line: Enter adds none, and
 * lines pasted into it are joined.
 */
export function oneLineField(onvalue: (value: string) => void): Attachment<HTMLTextAreaElement> {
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
