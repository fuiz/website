import { questionTexts, sameQuestion } from '$lib/questionTexts';
import { fixPublish } from '$lib/serverOnlyUtils';
import type { PublishedFuiz } from '$lib/types';

/** A quiz in the library with the questions of the one being published */
export type FoundInLibrary = {
	fuiz: Pick<
		PublishedFuiz,
		'id' | 'title' | 'author' | 'generated' | 'language' | 'subjects' | 'slides_count'
	> & { thumbnail: string | null; thumbnail_alt: string | null };
	/** Every question is in it, rather than most of them */
	all: boolean;
};

/** As many with the same words in the title are compared */
const CANDIDATES = 5;

/**
 * The quiz in the library that has at least half of these questions, if there is one. It is
 * looked for by title, as those who publish a copy tend to leave that as it was, and as the one
 * it was copied from on this device.
 */
export async function findInLibrary(
	quiz: { title: string; questions: string[]; source?: string },
	{ database, blobStorage }: Pick<App.Locals, 'database' | 'blobStorage'>
): Promise<FoundInLibrary | undefined> {
	const { questions, source } = quiz;
	if (!database || !blobStorage || questions.length === 0) return undefined;

	const [copied, alike] = await Promise.all([
		source ? database.getById(source) : null,
		quiz.title.trim() ? database.search(quiz.title, {}, CANDIDATES) : undefined
	]);
	const candidates = [...(copied ? [copied] : []), ...(alike?.results ?? [])];

	for (const candidate of candidates) {
		const raw = await blobStorage.get(String(candidate.id));
		if (!raw) continue;
		const { config } = JSON.parse(raw);
		const there = new Set(questionTexts(config).map(sameQuestion));
		const same = questions.filter((question) => there.has(question)).length;
		if (same * 2 < questions.length) continue;
		const {
			id,
			title,
			author,
			generated,
			language,
			subjects,
			slides_count,
			thumbnail,
			thumbnail_alt
		} = fixPublish(candidate);
		return {
			fuiz: {
				id,
				title,
				author,
				generated,
				language,
				subjects,
				slides_count,
				thumbnail: thumbnail ?? null,
				thumbnail_alt: thumbnail_alt ?? null
			},
			all: same === questions.length
		};
	}
	return undefined;
}

const plain = (title: string) => title.replace(/\s+/g, ' ').trim();

/** Of someone's open merge requests, the one that publishes a quiz with this title */
export const waitingFor = (title: string, open: { title: string; url: string }[]) =>
	open.find((request) => plain(request.title) === plain(`[Submission] ${title}`));
