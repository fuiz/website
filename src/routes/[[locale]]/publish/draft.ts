import type { Base64Media } from '$lib/types';

/** What has been filled in to publish a quiz */
export type PublishDraft = {
	author: string;
	language: string;
	subjects: string[];
	grades: string[];
	/** The guidelines ticked off */
	confirmed: string[];
};

const read = <T>(key: string): T | undefined => {
	try {
		return JSON.parse(sessionStorage.getItem(key) ?? 'null') ?? undefined;
	} catch {
		return undefined;
	}
};

const write = (key: string, value: unknown) => {
	try {
		sessionStorage.setItem(key, JSON.stringify(value));
	} catch {
		// Blocked, or a cover too big to keep: an older one would be the wrong one
		try {
			sessionStorage.removeItem(key);
		} catch {
			// Nothing is kept at all
		}
	}
};

/**
 * Keeps the publish form in this tab, as signing in again or changing the language leaves the
 * page. The cover is on its own: it can be big, and the rest changes with every letter typed.
 */
export function publishDraft(id: number) {
	const fields = `publish_${id}`;
	const cover = `publish_${id}_cover`;
	return {
		fields: () => read<PublishDraft>(fields),
		keepFields: (draft: PublishDraft) => write(fields, draft),
		/** `none` for a quiz published without a picture, undefined when none was picked */
		cover: () => read<Base64Media | 'none'>(cover),
		keepCover: (picked: Base64Media | 'none') => write(cover, picked),
		forget() {
			try {
				sessionStorage.removeItem(fields);
				sessionStorage.removeItem(cover);
			} catch {
				// Nothing was kept
			}
		}
	};
}
