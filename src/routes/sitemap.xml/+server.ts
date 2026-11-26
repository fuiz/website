import type { RequestHandler } from '@sveltejs/kit';
import * as sitemap from 'super-sitemap/sveltekit';

export const prerender = false;

export const GET: RequestHandler = async ({ url }) => {
	const text = await (
		await sitemap.response({
			origin: url.origin,
			locales: {
				default: 'en',
				alternates: ['ar', 'az', 'de', 'es', 'eu', 'fr', 'it', 'id', 'nl', 'pl', 'zh-cn']
			},
			excludeRoutePatterns: [
				// Every route param other than the locale
				/\/\[(?!\[locale\]\])/,
				// Routes that only redirect: /host goes to /create, /publish to the login page
				/\/(host|publish)$/
			]
		})
	).text();

	return new Response(text.replaceAll('https://www', 'http://www'), {
		headers: {
			'cache-control': 'max-age=0, s-maxage=3600',
			'content-type': 'text/xml'
		}
	});
};
