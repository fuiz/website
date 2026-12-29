import { describe, expect, it } from 'bun:test';
import { matchesSearch } from '../src/lib/titleSearch';

describe('matchesSearch', () => {
	it('finds words in any order, whatever their case and accents', () => {
		expect(matchesSearch('Révolution française, 1789', 'FRANCAISE revol')).toBe(true);
		expect(matchesSearch('Révolution française, 1789', 'revolution 1790')).toBe(false);
		expect(matchesSearch('أسئلةٌ عن التاريخ', 'التاريخ')).toBe(true);
	});
});
