import type { LibraryQuiz } from '$lib/client';
import { introduceQuestions } from '$lib/quiz/canonicalize';
import { getQuestions } from '$lib/server/library';
import type { IdlessFuizConfig, OnlineFuizMetadata, Source } from '$lib/types';

export type FuizDetails = {
	config: IdlessFuizConfig;
	sources: Source[];
	license: string | undefined;
};

/** The questions and credits of a published fuiz, which are kept apart from what lists show. */
export async function readDetails(
	fuiz: LibraryQuiz,
	fetch: typeof globalThis.fetch
): Promise<FuizDetails | null> {
	// Images are links to /api/library/image (or inline base64 for fuizzes synced
	// before images were stored separately)
	let onlineFuiz: ({ config: IdlessFuizConfig } & OnlineFuizMetadata) | undefined;
	try {
		onlineFuiz = await getQuestions(fetch, fuiz.id);
	} catch (cause) {
		console.error('Unreadable fuiz file', fuiz.id, cause);
	}
	// listed, but the file is missing or damaged: the page says so
	if (!onlineFuiz?.config) return null;

	return {
		config: fuiz.generated ? introduceQuestions(onlineFuiz.config) : onlineFuiz.config,
		sources: onlineFuiz.sources ?? [],
		license: onlineFuiz.license ?? fuiz.license ?? undefined
	};
}
