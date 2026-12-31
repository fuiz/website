import { introduceQuestions } from '$lib/canonicalize';
import type { IdlessFuizConfig, OnlineFuizMetadata, PublishedFuiz, Source } from '$lib/types';

export type FuizDetails = {
	config: IdlessFuizConfig;
	sources: Source[];
	license: string | undefined;
};

/** The questions and credits of a published fuiz, which are kept apart from what lists show. */
export async function readDetails(
	fuiz: PublishedFuiz,
	storage: App.Locals['blobStorage']
): Promise<FuizDetails | null> {
	const raw = await storage?.get(String(fuiz.id));
	// Images are links to /api/library/image (or inline base64 for fuizzes synced
	// before images were stored separately)
	let onlineFuiz: ({ config: IdlessFuizConfig } & OnlineFuizMetadata) | undefined;
	try {
		onlineFuiz = raw ? JSON.parse(raw) : undefined;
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
