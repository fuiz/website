import type { Handle, HandleFetch, ServerInit } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { createAI } from '$lib/ai/factory';
import { createBlobStorage } from '$lib/blob/factory';
import { createDatabase } from '$lib/db';
import { createKVStore } from '$lib/kv/factory';
import { defineServerLocaleStrategies, hasLocalePrefix } from '$lib/localeStrategies';
import { deLocalizeUrl } from '$lib/paraglide/runtime';
import { paraglideMiddleware } from '$lib/paraglide/server';
import { createSyncQueue, startSyncWorker } from '$lib/scripts/syncQueue';

defineServerLocaleStrategies();

/** On a long-running server, sync queued library fuizzes in the background */
export const init: ServerInit = async () => {
	// Cloudflare runs queued syncs itself (worker/index.ts), and Workers don't keep timers
	if (globalThis.navigator?.userAgent === 'Cloudflare-Workers') return;
	if (!env.GIT_BOT_TOKEN) return;
	const database = await createDatabase();
	const bucket = await createBlobStorage();
	if (database && bucket) startSyncWorker(database, bucket);
};

/** What the library server answers. The rest of /api is here. */
const LIBRARY = /^\/api\/library\/(offers|browse|more|ready-made|quiz)\b/;

/** Goes straight to the library server, rather than out to the internet and back in */
export const handleFetch: HandleFetch = async ({ event, request, fetch }) => {
	const { pathname, search } = new URL(request.url);
	if (!LIBRARY.test(pathname)) return fetch(request);
	const library = event.platform?.env?.LIBRARY;
	if (library) return library.fetch(request.url);
	return env.LIBRARY_URL ? fetch(env.LIBRARY_URL + pathname + search) : fetch(request);
};

export const handle: Handle = async ({ event, resolve }) => {
	event.locals.database = await createDatabase(event.platform?.env?.DATABASE);
	event.locals.blobStorage = await createBlobStorage(event.platform?.env?.BUCKET);
	event.locals.ai = await createAI(event.platform?.env?.AI);
	event.locals.shareStore = await createKVStore(event.platform?.env?.MAP, 'kv_share');
	event.locals.publishJobsStore = await createKVStore(
		event.platform?.env?.PUBLISH_JOBS,
		'kv_publish_jobs'
	);
	event.locals.syncQueue = createSyncQueue(
		event.platform,
		event.locals.database,
		event.locals.blobStorage
	);
	// An address with no route at all goes on, to the page that says so
	if (event.route.id !== null && !event.route.id.startsWith('/[[locale]]')) {
		// If the route is not localized
		const delocalizedUrl = deLocalizeUrl(event.request.url).pathname;
		const originalUrl = new URL(event.request.url).pathname;
		// and the delocalized URL differs from the original URL,
		// return a 404 response
		if (delocalizedUrl !== originalUrl) {
			return new Response(null, {
				status: 404
			});
		}
	}

	// Without a locale prefix, the language comes from the visitor's choice and Accept-Language
	const varies =
		event.route.id?.startsWith('/[[locale]]') && !hasLocalePrefix(new URL(event.request.url));

	return paraglideMiddleware(event.request, ({ request: localizedRequest, locale }) => {
		event.request = localizedRequest;
		return resolve(event, {
			transformPageChunk: ({ html }) => {
				return html.replace('%paraglide.lang%', locale).replace(
					'%paraglide.textDirection%',
					{
						ar: 'rtl',
						az: 'ltr',
						de: 'ltr',
						en: 'ltr',
						es: 'ltr',
						eu: 'ltr',
						fr: 'ltr',
						id: 'ltr',
						it: 'ltr',
						nl: 'ltr',
						pl: 'ltr',
						'pt-br': 'ltr',
						'zh-cn': 'ltr'
					}[locale] ?? 'ltr'
				);
			}
		});
	}).then((response) => {
		if (varies) {
			response.headers.append('Vary', 'Cookie, Accept-Language');
		}
		return response;
	});
};
