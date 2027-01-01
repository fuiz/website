import { getLocale } from '$lib/paraglide/runtime';

/**
 * Chrome can't write numbers in these two languages and falls back to English separators.
 * Indonesian writes them the same way: 1.234,5.
 */
const writtenLike: Partial<Record<string, string>> = { az: 'id', eu: 'id' };

/** The language to write numbers in: the site's, or one that writes them the same way. */
export const numberLocale = (locale: string = getLocale()): string => writtenLike[locale] ?? locale;

/** A number with the separators of the site's language. */
export const formatNumber = (value: number, options?: Intl.NumberFormatOptions): string =>
	value.toLocaleString(numberLocale(), options);
