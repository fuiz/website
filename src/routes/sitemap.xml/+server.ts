import type { RequestHandler } from '@sveltejs/kit';
import * as sitemap from 'super-sitemap/sveltekit';

export const prerender = false;

// Pages opt out by exporting `_excludeFromSitemap = true` from their +page.ts or
// +page.server.ts, e.g. routes that only redirect somewhere else.
const excludedRoutes = Object.entries(
	import.meta.glob<{ _excludeFromSitemap?: boolean }>('/src/routes/**/+page{,.server}.ts', {
		eager: true
	})
)
	.filter(([, page]) => page._excludeFromSitemap === true)
	.map(([file]) => file.replace(/^\/src\/routes/, '').replace(/\/\+page(\.server)?\.ts$/, ''))
	.map((route) => new RegExp(`^${route.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`));

export const GET: RequestHandler = async ({ url }) => {
	const response = await sitemap.response({
		origin: url.origin,
		locales: {
			default: 'en',
			alternates: ['ar', 'az', 'de', 'es', 'eu', 'fr', 'it', 'id', 'nl', 'pl', 'pt-br', 'zh-cn']
		},
		excludeRoutePatterns: [
			// Every route param other than the locale
			/\/\[(?!\[locale\]\])/,
			...excludedRoutes
		]
	});

	return new Response(await response.text(), {
		headers: {
			'cache-control': 'max-age=0, s-maxage=3600',
			'content-type': 'text/xml'
		}
	});
};
