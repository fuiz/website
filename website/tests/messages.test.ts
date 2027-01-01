import { describe, expect, it } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

type Variants = { selectors: string[]; match: Record<string, string> }[];

const folder = join(import.meta.dir, '../../messages');

describe('messages with plurals', () => {
	// A number whose plural form has no text would show the message's key instead.
	for (const file of readdirSync(folder)) {
		it(`${file} has a text for every number`, () => {
			const messages: Record<string, string | Variants> = JSON.parse(
				readFileSync(join(folder, file), 'utf8')
			);
			const incomplete = Object.entries(messages)
				.filter(([, message]) => typeof message !== 'string')
				.filter(([, message]) => {
					const [{ selectors, match }] = message as Variants;
					return !(selectors.map((selector) => `${selector}=*`).join(', ') in match);
				})
				.map(([key]) => key);
			expect(incomplete).toEqual([]);
		});
	}
});
