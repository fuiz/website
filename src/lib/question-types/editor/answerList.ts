import { tick } from 'svelte';
import type { Attachment } from 'svelte/attachments';
import { limits } from '$lib/limits';
import { splitList } from '$lib/typing';

export type AnswerList = {
	/** The answers as they are now */
	texts: () => string[];
	set: (index: number, text: string) => void;
	add: (text: string) => void;
	remove: (index: number) => void;
	max: number;
};

const fields = (list: HTMLElement) => [...list.querySelectorAll('textarea')];

/** Adds an answer and goes to it. */
export async function addAnswer(list: HTMLElement | undefined, answers: AnswerList) {
	if (answers.texts().length >= answers.max) return;
	answers.add('');
	await tick();
	if (list) fields(list).at(-1)?.focus();
}

/**
 * Makes a list of answers quick to type: Enter goes to the next one, adding it after the last,
 * and a list pasted into an empty answer becomes one answer per line.
 */
export function answerList(answers: AnswerList): Attachment<HTMLElement> {
	return (list) => {
		const indexOf = (target: EventTarget | null) =>
			target instanceof HTMLTextAreaElement ? fields(list).indexOf(target) : -1;

		/** The answer Enter added last, which goes again if it is left empty */
		let extra: HTMLTextAreaElement | undefined;

		const keydown = async (event: KeyboardEvent) => {
			// Enter also accepts a word being composed, as in Chinese
			if (event.key !== 'Enter' || event.isComposing) return;
			const index = indexOf(event.target);
			if (index === -1) return;
			event.preventDefault();
			const next = fields(list).at(index + 1);
			if (next) next.focus();
			else if (answers.texts()[index]?.trim() && answers.texts().length < answers.max) {
				await addAnswer(list, answers);
				extra = fields(list).at(-1);
			}
		};

		const focusout = (event: FocusEvent) => {
			// Going to another window isn't leaving the field
			if (event.target !== extra || !extra || !document.hasFocus()) return;
			const row = [...list.children].find((child) => child.contains(extra ?? null));
			if (event.relatedTarget instanceof Node && row?.contains(event.relatedTarget)) return;
			const index = indexOf(extra);
			extra = undefined;
			if (index !== -1 && !answers.texts()[index]?.trim()) answers.remove(index);
		};

		const paste = async (event: ClipboardEvent) => {
			const index = indexOf(event.target);
			if (index === -1 || answers.texts()[index]) return;
			const lines = splitList(event.clipboardData?.getData('text/plain') ?? '').map((line) =>
				line.slice(0, limits.fuiz.maxAnswerTextLength)
			);
			if (lines.length < 2) return;
			event.preventDefault();
			// Into the empty answers from here on, then into new ones
			let at = index;
			for (const line of lines) {
				while (at < answers.texts().length && answers.texts()[at]) at++;
				if (at < answers.texts().length) answers.set(at, line);
				else if (answers.texts().length < answers.max) answers.add(line);
			}
			await tick();
			fields(list).at(-1)?.focus();
		};

		list.addEventListener('keydown', keydown);
		list.addEventListener('paste', paste);
		list.addEventListener('focusout', focusout);
		return () => {
			list.removeEventListener('keydown', keydown);
			list.removeEventListener('paste', paste);
			list.removeEventListener('focusout', focusout);
		};
	};
}
