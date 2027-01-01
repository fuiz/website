import { getLocale } from '$lib/paraglide/runtime';

/**
 * Chrome has no month names for these two languages: it writes "2025 M12 17" or English ones.
 * They get the date in figures, from a language that writes it in the same order.
 */
const inFigures: Partial<Record<string, string>> = { az: 'de', eu: 'ja' };

/** A date formatter for the language of the site. */
export function dateFormatter(options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
	const locale = getLocale();
	const figures = inFigures[locale];
	return figures
		? new Intl.DateTimeFormat(figures, { dateStyle: 'medium', timeStyle: options.timeStyle })
		: new Intl.DateTimeFormat(locale, options);
}

/** The day something was last touched, with the year only when it is another one. */
export function shortDate(when: number): string {
	const date = new Date(when);
	const isThisYear = date.getFullYear() === new Date().getFullYear();
	return dateFormatter(
		isThisYear
			? { month: 'short', day: 'numeric' }
			: { year: 'numeric', month: 'numeric', day: 'numeric' }
	).format(date);
}
