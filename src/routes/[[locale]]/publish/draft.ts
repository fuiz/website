import type { Base64Media } from '$lib/types';

/** What has been filled in to publish a quiz */
export type PublishDraft = {
	author: string;
	language: string;
	subjects: string[];
	grades: string[];
	/** To the guidelines and the license */
	agreed: boolean;
	/** The name taken from the account that was signed in, rather than typed */
	accountName?: string;
};

/** One of the quiz's own pictures is only noted: it is in the quiz, as long as it stays there */
type KeptCover = 'none' | { uploaded: Base64Media } | { fromQuiz: string };

/** Tells pictures apart without keeping all of one */
const mark = ({ Image: { Base64: image } }: Base64Media) =>
	`${image.data.length} ${image.data.slice(-64)}`;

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
		/** null for a quiz published without a picture, undefined when none was picked */
		cover(images: Base64Media[]): Base64Media | null | undefined {
			const kept = read<KeptCover>(cover);
			if (kept === 'none') return null;
			if (!kept) return undefined;
			if ('fromQuiz' in kept) return images.find((image) => mark(image) === kept.fromQuiz);
			return kept.uploaded;
		},
		keepCover(picked: Base64Media | null, images: Base64Media[]) {
			const fromQuiz = picked && images.some((image) => mark(image) === mark(picked));
			const kept: KeptCover =
				picked === null ? 'none' : fromQuiz ? { fromQuiz: mark(picked) } : { uploaded: picked };
			write(cover, kept);
		},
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
