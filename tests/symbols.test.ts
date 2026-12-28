import { describe, expect, it } from 'bun:test';
import { DEFAULT_SYMBOL_SET, resolveSymbolSet, symbolFor, symbolSets } from '../src/lib/symbols';

const sets = Object.entries(symbolSets);

describe('symbol sets', () => {
	it.each(sets)('%s has a different symbol for each of the eight colours', (_, set) => {
		expect(set.symbols).toHaveLength(8);
		expect(new Set(set.symbols.map((symbol) => symbol.label())).size).toBe(8);
	});

	// The game server refuses a game whose names it can't relay.
	it.each(sets)('%s is a name the game server accepts', (name) => {
		expect(name).toMatch(/^[a-z0-9-]{1,24}$/);
	});

	it.each(sets)('%s is found by its name', (name, set) => {
		expect(resolveSymbolSet(name)).toBe(set);
	});

	it.each([
		undefined,
		null,
		'',
		'not-released-yet',
		'constructor',
		'__proto__'
	])('uses the default for %p', (name) => {
		expect(resolveSymbolSet(name)).toBe(symbolSets[DEFAULT_SYMBOL_SET]);
	});

	it('starts over after the last symbol', () => {
		const set = symbolSets.chess;
		expect(symbolFor(set, 8)).toBe(set.symbols[0]);
		expect(symbolFor(set, 9)).toBe(set.symbols[1]);
	});
});
