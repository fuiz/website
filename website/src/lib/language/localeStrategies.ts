import { keepTypedFields } from '$lib/browser/typedFields';
import {
	cookieMaxAge,
	defineCustomServerStrategy,
	deLocalizeUrl,
	extractLocaleFromHeader,
	extractLocaleFromUrl,
	getLocale,
	type Locale,
	locales,
	setLocale,
	toLocale
} from '$lib/paraglide/runtime';
import { nativeLanguageName } from './contentLanguages';

/**
 * Holds the language a visitor picked, in the language switcher or on the
 * landing page. Only `chooseLocale` writes it, so opening a localized link never
 * changes it.
 */
export const chosenLocaleCookie = 'FUIZ_LOCALE';

/** The site's languages by what they call themselves, the order people look for theirs in. */
export const localesByName: readonly Locale[] = [...locales].sort((a, b) =>
	nativeLanguageName(a).localeCompare(nativeLanguageName(b), 'en')
);

/** Switches the interface to `locale` and remembers it as the visitor's choice. */
export function chooseLocale(locale: Locale) {
	// biome-ignore lint/suspicious/noDocumentCookie: written synchronously so it is set before setLocale navigates
	document.cookie = `${chosenLocaleCookie}=${locale}; path=/; max-age=${cookieMaxAge}; samesite=lax`;
	// The page stays as it is for the language it is in
	if (locale !== getLocale()) keepTypedFields();
	setLocale(locale);
}

export function hasLocalePrefix(url: URL): boolean {
	return deLocalizeUrl(url).pathname !== url.pathname;
}

/** A locale prefix in the URL always wins. */
function localeFromPrefix(request: Request): Locale | undefined {
	const url = new URL(request.url);
	return hasLocalePrefix(url) ? extractLocaleFromUrl(url) : undefined;
}

function localeFromChoice(request: Request): Locale | undefined {
	const prefix = `${chosenLocaleCookie}=`;
	return toLocale(
		request.headers
			.get('cookie')
			?.split(';')
			.map((cookie) => cookie.trim())
			.find((cookie) => cookie.startsWith(prefix))
			?.slice(prefix.length)
	);
}

/**
 * Registers the server side of the strategies in `vite.config.ts`. Paraglide
 * runs custom strategies before built-in ones, so a URL without a locale prefix
 * resolves to the chosen language, then `Accept-Language`, and only then to the
 * base locale through `url`. `paraglideMiddleware` redirects to the localized
 * URL whenever that differs from the base locale.
 *
 * The client registers none of them and resolves through `url` alone: the
 * server has already redirected any URL that would resolve differently.
 */
export function defineServerLocaleStrategies() {
	const fromRequest = (getLocale: (request: Request) => Locale | undefined) => ({
		getLocale: (request?: Request) => request && getLocale(request)
	});
	defineCustomServerStrategy('custom-prefix', fromRequest(localeFromPrefix));
	defineCustomServerStrategy('custom-choice', fromRequest(localeFromChoice));
	defineCustomServerStrategy('custom-acceptLanguage', fromRequest(extractLocaleFromHeader));
}
