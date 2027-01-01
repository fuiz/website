import { tick } from 'svelte';
import type { Attachment } from 'svelte/attachments';
import { limits } from '$lib/limits';
import { isInCodeBlock } from '$lib/text/markup';
import { composes, copiedText, fitBytes, splitList } from '$lib/text/typing';

export type AnswerList = {
	/** The answers as they are now */
	texts: () => string[];
	set: (index: number, text: string) => void;
	add: (text: string) => void;
	remove: (index: number) => void;
	/** Puts an answer in another place, where the order is the author's to choose */
	move?: (from: number, to: number) => void;
	max: number;
};

/** What stands for a picture that nobody described among the texts, so its answer isn't empty */
export const PICTURE = '\ufffc';

/** Tells that more answers were pasted than there is room for, with how many there is */
export const LEFT_OUT = 'answersleftout';

/** The answers a list on the page is for */
const lists = new WeakMap<Element, AnswerList>();

/** The fields of the answers there are, without those still on their way out */
const fields = (list: HTMLElement) =>
	[...list.querySelectorAll('textarea')].filter((field) => !field.closest('[inert]'));

/** Whether it is code of several lines that is being written, where Enter starts a new one */
export const isWritingLines = (field: EventTarget | null) =>
	field instanceof HTMLTextAreaElement &&
	field.dataset.rich !== undefined &&
	isInCodeBlock(field.value, field.selectionStart);

/** Takes an item of a list to another place in it. */
export function moveItem<T>(items: T[], from: number, to: number) {
	items.splice(to, 0, ...items.splice(from, 1));
}

/** Puts answers into the empty ones from `at` on, then into new ones, and goes to the last. */
async function fill(list: HTMLElement, answers: AnswerList, lines: string[], at = 0) {
	let left = 0;
	for (const line of lines) {
		const text = fitBytes(line, limits.fuiz.maxAnswerTextLength);
		while (at < answers.texts().length && answers.texts()[at]) at++;
		if (at < answers.texts().length) answers.set(at, text);
		else if (answers.texts().length < answers.max) answers.add(text);
		else left++;
	}
	await tick();
	fields(list).at(-1)?.focus();
	if (left > 0)
		list.dispatchEvent(new CustomEvent(LEFT_OUT, { bubbles: true, detail: answers.max }));
}

/** Pastes another text than the one copied, in a way that can be undone. */
export function pasteInstead(event: ClipboardEvent, text: string) {
	if (document.execCommand('insertText', false, text)) event.preventDefault();
}

/** Fills in the answers of the question in `editor`, if it has any and none are written yet. */
export function pasteAnswers(editor: HTMLElement, lines: string[]): boolean {
	const list = editor.querySelector<HTMLElement>('[data-answers]');
	const answers = list && lists.get(list);
	if (!answers || answers.texts().some((text) => text.trim())) return false;
	fill(list, answers, lines);
	return true;
}

/** Adds an answer and goes to it. */
export async function addAnswer(list: HTMLElement | undefined, answers: AnswerList) {
	if (answers.texts().length >= answers.max) return;
	answers.add('');
	await tick();
	if (list) fields(list).at(-1)?.focus();
}

/** Removes an answer and goes to the button that removes the next, or to the one adding answers. */
export async function removeAnswer(
	list: HTMLElement | undefined,
	answers: AnswerList,
	index: number
) {
	answers.remove(index);
	await tick();
	if (!list) return;
	const left = fields(list);
	const next = left.at(Math.min(index, left.length - 1));
	const row = [...list.children].find((child) => next && child.contains(next));
	[...(row ?? list).querySelectorAll('button')].at(-1)?.focus({ preventScroll: true });
}

/**
 * Makes a list of answers quick to type: Enter goes to the next one, adding it after the last,
 * and a list pasted into an empty answer becomes one answer per line. With Alt, the arrow keys
 * move the answer being typed.
 */
export function answerList(answers: AnswerList): Attachment<HTMLElement> {
	return (list) => {
		const indexOf = (target: EventTarget | null) =>
			target instanceof HTMLTextAreaElement ? fields(list).indexOf(target) : -1;

		/** The answer Enter added last, which goes again if it is left empty */
		let extra: HTMLTextAreaElement | undefined;

		const keydown = async (event: KeyboardEvent) => {
			const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
			if (step && event.altKey && answers.move) {
				const field = event.target;
				const from = indexOf(field);
				if (from === -1 || !(field instanceof HTMLTextAreaElement)) return;
				event.preventDefault();
				if (from + step < 0 || from + step >= answers.texts().length) return;
				const caret = field.selectionStart;
				answers.move(from, from + step);
				await tick();
				// Taken to another place in the page, the field loses the focus
				field.focus();
				field.setSelectionRange(caret, caret);
				return;
			}
			if (event.key !== 'Enter' || composes(event) || event.ctrlKey || event.metaKey) return;
			const index = indexOf(event.target);
			if (index === -1 || isWritingLines(event.target)) return;
			event.preventDefault();
			const next = fields(list).at(index + 1);
			if (next) next.focus();
			else if (answers.texts()[index]?.trim() && answers.texts().length < answers.max) {
				await addAnswer(list, answers);
				extra = fields(list).at(-1);
			}
		};

		/** Whether a mouse button is down, for a click that isn't over yet */
		let pressing = false;
		const mousedown = () => {
			pressing = true;
		};
		const mouseup = () => {
			pressing = false;
		};

		const focusout = async (event: FocusEvent) => {
			// Going to another window isn't leaving the field
			if (event.target !== extra || !extra || !document.hasFocus()) return;
			const row = [...list.children].find((child) => child.contains(extra ?? null));
			if (event.relatedTarget instanceof Node && row?.contains(event.relatedTarget)) return;
			const left = extra;
			extra = undefined;
			// Going at once, it would move what is being clicked away from under the mouse
			if (pressing) {
				await new Promise((resolve) => addEventListener('mouseup', resolve, { once: true }));
				await new Promise((resolve) => setTimeout(resolve));
			}
			const index = indexOf(left);
			if (index !== -1 && !answers.texts()[index]?.trim()) answers.remove(index);
		};

		const paste = async (event: ClipboardEvent) => {
			const index = indexOf(event.target);
			const field = event.target;
			if (index === -1 || !(field instanceof HTMLTextAreaElement)) return;
			// Over an answer that is selected whole it goes too
			const { value, selectionStart, selectionEnd } = field;
			if (value.slice(0, selectionStart) + value.slice(selectionEnd)) return;
			const text = event.clipboardData?.getData('text/plain') ?? '';
			const lines = splitList(copiedText(event.clipboardData));
			if (lines.length < 2) {
				// One without its mark, or its quotes
				if (lines.length === 1 && lines[0] !== text.trim()) pasteInstead(event, lines[0]);
				return;
			}
			event.preventDefault();
			answers.set(index, '');
			await fill(list, answers, lines, index);
		};

		lists.set(list, answers);
		list.dataset.answers = '';
		list.addEventListener('keydown', keydown);
		list.addEventListener('paste', paste);
		list.addEventListener('focusout', focusout);
		addEventListener('mousedown', mousedown, { capture: true });
		addEventListener('mouseup', mouseup, { capture: true });
		return () => {
			list.removeEventListener('keydown', keydown);
			list.removeEventListener('paste', paste);
			list.removeEventListener('focusout', focusout);
			removeEventListener('mousedown', mousedown, { capture: true });
			removeEventListener('mouseup', mouseup, { capture: true });
		};
	};
}
