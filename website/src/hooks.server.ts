import type { Handle, HandleFetch } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { defineServerLocaleStrategies, hasLocalePrefix } from '$lib/language/localeStrategies';
import { deLocalizeUrl } from '$lib/paraglide/runtime';
import { paraglideMiddleware } from '$lib/paraglide/server';

defineServerLocaleStrategies();

/** What the library server answers */
const LIBRARY = /^\/api\/(library|git|share)\//;

/** Goes straight to the library server, rather than out to the internet and back in */
export const handleFetch: HandleFetch = async ({ event, request, fetch }) => {
	const { origin, pathname, search } = new URL(request.url);
	if (origin !== event.url.origin || !LIBRARY.test(pathname)) return fetch(request);
	const library = event.platform?.env?.LIBRARY;
	const headers = { cookie: event.request.headers.get('cookie') ?? '' };
	if (library) return library.fetch(request.url, { headers });
	return fetch((env.LIBRARY_URL ?? origin) + pathname + search, { headers });
};

export const handle: Handle = async ({ event, resolve }) => {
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
