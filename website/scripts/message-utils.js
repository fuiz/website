import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const messagesDir = join(import.meta.dirname, '..', '..', 'messages');

/**
 * Load translation key-value pairs for a given locale.
 * @param {string} locale - Locale code (e.g. 'en', 'ar', 'de'). Defaults to 'en'.
 * @returns {Record<string, string | object[]>} Map of translation keys to their messages: a
 *   string, or an array of variant objects for a message with variants (plurals).
 */
export function getTranslations(locale = 'en') {
	const data = JSON.parse(readFileSync(join(messagesDir, `${locale}.json`), 'utf-8'));
	delete data.$schema;
	return data;
}

/**
 * List all available locale codes by scanning the messages directory.
 * @returns {string[]} Array of locale codes (e.g. ['ar', 'az', 'de', 'en', ...]).
 */
export function getLocales() {
	return readdirSync(messagesDir)
		.filter((f) => f.endsWith('.json'))
		.map((f) => f.replace('.json', ''));
}

/**
 * Every text a message can show: the string itself, or each variant of a message with
 * variants (`[{ declarations, selectors, match: { "countPlural=one": "..." } }]`).
 * @param {string | object[]} message
 * @returns {string[]}
 */
export function messageTexts(message) {
	if (typeof message === 'string') return [message];
	return message.flatMap((variants) => Object.values(variants.match ?? {}));
}
