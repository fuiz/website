import type { LibraryOffers, LibraryQuiz } from '$lib/client';

/** `fetch` of a page being loaded. `handleFetch` in hooks.server.ts knows the way to the library. */
type Fetch = typeof globalThis.fetch;

/** What the library server says at an address, or nothing if there is no such thing. */
export async function askLibrary<T>(fetch: Fetch, path: string): Promise<T | undefined> {
	const response = await fetch(`/api/library/${path}`);
	if (response.status === 404) return undefined;
	if (!response.ok) throw new Error(`The library said ${response.status} to ${path}`);
	return response.json();
}

export const getQuiz = (fetch: Fetch, id: string) =>
	askLibrary<LibraryQuiz>(fetch, `quiz/${encodeURIComponent(id)}`);

/** Its questions, as they were published. What is in them depends on how long ago that was. */
export const getQuestions = <T>(fetch: Fetch, id: string) =>
	askLibrary<T>(fetch, `quiz/${encodeURIComponent(id)}/questions`);

/** How long an answer is used again, rather than every visit asking the library */
const FRESH_MS = 10 * 60 * 1000;

const answers = new Map<string, { at: number; answer: unknown }>();

/** The same answer for everyone who asks within a few minutes. One that failed isn't kept. */
async function askNowAndThen<T>(fetch: Fetch, path: string): Promise<T | undefined> {
	const last = answers.get(path);
	if (last && Date.now() - last.at < FRESH_MS) return last.answer as T | undefined;
	const answer = await askLibrary<T>(fetch, path);
	answers.set(path, { at: Date.now(), answer });
	return answer;
}

/** What the library server has. Nothing, where there is none. */
export async function getOffers(fetch: Fetch): Promise<LibraryOffers> {
	try {
		const offers = await askNowAndThen<LibraryOffers>(fetch, 'offers');
		if (offers) return offers;
	} catch (error) {
		console.error('Failed to ask what the library has', error);
	}
	return { library: false, pictures: false };
}

/** A few quizzes in a language, for a page that is about something else */
export async function getReadyMade(fetch: Fetch, locale: string): Promise<LibraryQuiz[]> {
	try {
		return (await askNowAndThen<LibraryQuiz[]>(fetch, `ready-made?locale=${locale}`)) ?? [];
	} catch (error) {
		console.error('Failed to pick quizzes from the library', error);
		return [];
	}
}
