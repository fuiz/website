import { getLocale } from './paraglide/runtime';
import { isolate } from './util';

/** Names in a sentence, each in its own direction, joined as the language does. */
export const listNames = (names: string[]): string =>
	new Intl.ListFormat(getLocale()).format(names.map((name) => isolate(name)));
