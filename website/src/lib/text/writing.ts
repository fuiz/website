import { isInCodeBlock } from './markup';

type Field = HTMLTextAreaElement;

/** Puts a text where the selection is, in a way the browser can undo, and the caret inside it. */
export function insertText(field: Field, text: string, caret = text.length) {
	field.focus();
	const at = field.selectionStart;
	if (!document.execCommand('insertText', false, text)) {
		field.setRangeText(text);
		field.dispatchEvent(new Event('input', { bubbles: true }));
	}
	field.setSelectionRange(at + caret, at + caret);
}

/** Puts a mark on both sides of what is selected, or takes it away where it already is there. */
export function toggleMark(field: Field, mark: string) {
	const { value, selectionStart: from, selectionEnd: to } = field;
	const selected = value.slice(from, to);
	const isAround = value.slice(0, from).endsWith(mark) && value.slice(to).startsWith(mark);
	if (isAround) {
		field.setSelectionRange(from - mark.length, to + mark.length);
		insertText(field, selected);
	} else if (
		selected.length > 2 * mark.length &&
		selected.startsWith(mark) &&
		selected.endsWith(mark)
	) {
		insertText(field, selected.slice(mark.length, -mark.length));
	} else {
		// A mark counts only right beside a word, and a double click takes the space after it too
		const [, before, words, after] = /^(\s*)([\s\S]*?)(\s*)$/.exec(selected) ?? ['', '', '', ''];
		const start = before.length + mark.length;
		insertText(field, before + mark + words + mark + after, start + words.length);
		const at = field.selectionStart;
		field.setSelectionRange(at - words.length, at);
	}
}

/** Starts code of several lines, or marks what is selected as code. */
export function toggleCode(field: Field, hasLines: boolean) {
	const { value, selectionStart, selectionEnd } = field;
	const isEmpty = selectionStart === selectionEnd;
	const besideMark = value[selectionStart - 1] === '`' && value[selectionStart] === '`';
	if (hasLines && isEmpty && !besideMark && !isInCodeBlock(value, selectionStart)) {
		// On lines of its own
		const start = /[^\n]$/.test(value.slice(0, selectionStart)) ? '\n```\n' : '```\n';
		insertText(field, `${start}\n\`\`\``, start.length);
	} else toggleMark(field, '`');
}

/** Takes away marks around nothing, left by whoever thought better of it. */
export function dropEmptyMarks(field: Field) {
	const { value, selectionStart: at } = field;
	for (const [open, close] of [
		['\n```\n', '\n```'],
		['```\n', '\n```'],
		['**', '**'],
		['`', '`']
	]) {
		if (!value.slice(0, at).endsWith(open) || !value.slice(at).startsWith(close)) continue;
		field.value = value.slice(0, at - open.length) + value.slice(at + close.length);
		field.dispatchEvent(new Event('input', { bubbles: true }));
		return;
	}
}

/** The maths the caret is in, with where it starts and ends */
export function mathsAt(text: string, at: number) {
	for (const match of text.matchAll(/\$\$(?!\s)([^$]+?)(?<!\s)\$\$/g)) {
		const end = match.index + match[0].length;
		if (match.index <= at && at <= end) return { start: match.index, end, latex: match[1] };
	}
	return undefined;
}
