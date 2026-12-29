import { picksFor } from '$lib/landing/readyMade';
import { readLibraryQuery } from '$lib/libraryQuery';
import { getLocale } from '$lib/paraglide/runtime';
import { fixPublish } from '$lib/serverOnlyUtils';
import type { PublishedFuiz } from '$lib/types';
import type { PageServerLoad } from './$types';

async function getPlayersJoined(platform: Readonly<App.Platform> | undefined) {
	try {
		return (await platform?.env?.COUNTER?.getAllCounts())?.player_count;
	} catch {
		return undefined;
	}
}

const SHOWN = 3;
/** Enough to find that many with a picture, each on another subject */
const LOOKED_THROUGH = 24;

/** How long the same ones are shown, rather than every visit asking the database */
const FRESH_MS = 10 * 60 * 1000;

const picked = new Map<string, { at: number; fuizzes: PublishedFuiz[] }>();

/**
 * The quizzes picked for the visitor's language. Where the library doesn't have them, a few
 * others: those made by people first, and only ones with a picture, as a row of empty covers
 * says nothing.
 */
async function getReadyMade(locals: App.Locals): Promise<PublishedFuiz[]> {
	const db = locals.database;
	if (!db) return [];
	const locale = getLocale();
	const kept = picked.get(locale);
	if (kept && Date.now() - kept.at < FRESH_MS) return kept.fuizzes;
	try {
		const chosen = await Promise.all(picksFor(locale).ids.map((id) => db.getById(id)));
		if (chosen.every((fuiz) => fuiz?.thumbnail_file)) {
			const fuizzes = chosen.filter((fuiz) => fuiz !== null).map(fixPublish);
			picked.set(locale, { at: Date.now(), fuizzes });
			return fuizzes;
		}
		const { languages } = readLibraryQuery(
			new URLSearchParams(),
			locale,
			await db.getDistinctLanguages()
		);
		const [community, any] = await Promise.all([
			db.search('', { languages, community: true }, LOOKED_THROUGH),
			db.search('', { languages }, LOOKED_THROUGH)
		]);
		const found = [...community.results, ...any.results]
			.filter((fuiz, i, all) => all.findIndex(({ id }) => id === fuiz.id) === i)
			.map(fixPublish)
			.filter((fuiz) => fuiz.thumbnail);
		const subjects = new Set<string | undefined>();
		const varied = found.filter(({ subjects: [subject] }) => {
			if (subjects.has(subject)) return false;
			subjects.add(subject);
			return true;
		});
		const fuizzes = [...new Set([...varied, ...found])].slice(0, SHOWN);
		picked.set(locale, { at: Date.now(), fuizzes });
		return fuizzes;
	} catch (error) {
		console.error('Failed to pick quizzes from the library', error);
		return [];
	}
}

export const load = (async ({ platform, locals }) => {
	const [playersJoined, readyMade] = await Promise.all([
		getPlayersJoined(platform),
		getReadyMade(locals)
	]);
	return { playersJoined, readyMade };
}) satisfies PageServerLoad;
