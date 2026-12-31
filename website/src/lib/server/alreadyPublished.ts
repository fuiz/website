import type { LibraryPage, LibraryQuiz } from '$lib/client';
import { questionTexts, sameQuestion } from '$lib/questionTexts';
import { askLibrary, getQuestions, getQuiz } from './library';

/** A quiz in the library with the questions of the one being published */
export type FoundInLibrary = {
	fuiz: LibraryQuiz;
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
	fetch: typeof globalThis.fetch
): Promise<FoundInLibrary | undefined> {
	const { questions, source } = quiz;
	if (questions.length === 0) return undefined;

	const asked = new URLSearchParams({ q: quiz.title, lang: 'all' });
	const [copied, alike] = await Promise.all([
		source ? getQuiz(fetch, source) : undefined,
		quiz.title.trim() ? askLibrary<LibraryPage>(fetch, `more?${asked}`) : undefined
	]);
	const candidates = [...(copied ? [copied] : []), ...(alike?.results.slice(0, CANDIDATES) ?? [])];

	for (const fuiz of candidates) {
		const published = await getQuestions<{ config: { slides: object[] } }>(fetch, fuiz.id);
		if (!published) continue;
		const there = new Set(questionTexts(published.config).map(sameQuestion));
		const same = questions.filter((question) => there.has(question)).length;
		if (same * 2 >= questions.length) return { fuiz, all: same === questions.length };
	}
	return undefined;
}

const plain = (title: string) => title.replace(/\s+/g, ' ').trim();

/** Of someone's open merge requests, the one that publishes a quiz with this title */
export const waitingFor = (title: string, open: { title: string; url: string }[]) =>
	open.find((request) => plain(request.title) === plain(`[Submission] ${title}`));
