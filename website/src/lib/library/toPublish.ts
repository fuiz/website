import * as m from '$lib/paraglide/messages.js';
import { locales } from '$lib/paraglide/runtime.js';
import { remembered } from '$lib/remembered';
import type { Creation } from '$lib/types';
import { toSorted } from '$lib/util';

/** Kept from when it is sent for review, so that it isn't listed again */
export const notePublished = (uniqueId: string) => remembered.set(`published_${uniqueId}`, '1');

/**
 * Remembers whether there is a quiz to publish, so that from the next visit on the button for it
 * is there from the first frame: a script in `app.html` puts this on the document.
 */
export function noteSuggestion(found: boolean): void {
	if (found) remembered.set('suggests', '1');
	else remembered.forget('suggests');
	document.documentElement.toggleAttribute('data-suggests', found);
}

/** Those that came from the library or a share link, which are somebody else's */
function copies(): Set<string> {
	const found = new Set<string>();
	try {
		for (const key of Object.keys(localStorage)) {
			if (!key.startsWith('copy_')) continue;
			const uniqueId = localStorage.getItem(key)?.split(' ')[1];
			if (uniqueId) found.add(uniqueId);
		}
	} catch {
		// Storage is blocked, and there are no quizzes then either
	}
	return found;
}

/** The quiz in the library that this one was copied from on this device, if it was */
export function librarySource(uniqueId: string): string | undefined {
	try {
		for (const key of Object.keys(localStorage)) {
			const id = /^copy_library_([^_]+)/.exec(key)?.[1];
			if (id && localStorage.getItem(key)?.split(' ')[1] === uniqueId) return id;
		}
	} catch {
		// Storage is blocked
	}
	return undefined;
}

/** Whether it still has no name, or the one every new quiz starts with, in any language */
export const isUntitled = (title: string) =>
	title.trim() === '' || locales.some((locale) => m.untitled({}, { locale }) === title.trim());

/** The visitor's own quizzes that could go to the library, the last one worked on first. */
export function quizzesToPublish(creations: Creation[]): Creation[] {
	const copied = copies();
	return toSorted(creations, (a, b) => b.lastEdited - a.lastEdited).filter(
		({ uniqueId, title, slidesCount }) =>
			!isUntitled(title) &&
			slidesCount > 0 &&
			!copied.has(uniqueId) &&
			remembered.get(`published_${uniqueId}`) === undefined
	);
}
