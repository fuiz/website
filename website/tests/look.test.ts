import { describe, expect, it } from 'bun:test';
import look from '../../design/look.json';
import { symbolSets } from '../src/lib/symbols';

describe('the sets of symbols in design/look.json', () => {
	// The website knows each by name, to draw it and to read it out.
	it.each(look.symbolSets)('the website has all of $name', ({ name, symbols }) => {
		const set = symbolSets[name as keyof typeof symbolSets];
		expect(set.name()).toBeTruthy();
		expect(set.symbols).toHaveLength(symbols.length);
		for (const symbol of set.symbols) expect(symbol?.label()).toBeTruthy();
	});

	it('are all the website offers names for', () => {
		expect(Object.keys(symbolSets)).toEqual(look.symbolSets.map((set) => set.name));
	});
});
