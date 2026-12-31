/** What the service worker makes of an address when there is no connection. */

/** Pages about what is saved in this browser. All others are made by the server. */
const LOCAL = /^\/(create|host|reports(\/\d+)?|quiz\/\d+(\/(edit|host|practice))?)$/;

const DATA = '/__data.json';

/** The address apart from its language, as `/quiz/3` of `/de/quiz/3` */
export function pathOf(
	pathname: string,
	locales: readonly string[]
): { locale: string | undefined; path: string; isData: boolean } {
	const isData = pathname.endsWith(DATA);
	const page = isData ? pathname.slice(0, -DATA.length) : pathname;
	const [, first] = page.split('/');
	const locale = locales.includes(first) ? first : undefined;
	const path = (locale ? page.slice(locale.length + 1) : page).replace(/\/$/, '');
	return { locale, path: path || '/', isData };
}

export const isLocal = (path: string) => LOCAL.test(path);

/** The page without content, which reads its address by itself, in the language of the address */
export function inLanguage(shell: string, locale: string): string {
	const direction = locale === 'ar' ? 'rtl' : 'ltr';
	return shell.replace(/<html[^>]*>/, (tag) =>
		tag.replace(/\blang="[^"]*"/, `lang="${locale}"`).replace(/\bdir="[^"]*"/, `dir="${direction}"`)
	);
}

/**
 * What the server would say about a page. The main page is about the library and about games, so
 * whoever opens it is sent on to their quizzes. Nothing for what can't be opened: the site then
 * says that there is no connection.
 */
export function dataFor(
	path: string,
	locale: string | undefined,
	layout: unknown
): object | undefined {
	if (path === '/') {
		return { type: 'redirect', location: `${locale ? `/${locale}` : ''}/create` };
	}
	if (isLocal(path)) return { type: 'data', nodes: [null, layout, null] };
	return undefined;
}

/** The site's own files that a page asks for */
export const filesIn = (html: string): string[] => [
	...new Set(html.match(/\/_app\/immutable\/[\w./-]+/g))
];
