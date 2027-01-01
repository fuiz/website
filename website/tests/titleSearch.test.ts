import { describe, expect, it } from 'bun:test';
import { matchesSearch } from '../src/lib/text/titleSearch';

describe('matchesSearch', () => {
	it('finds words in any order, whatever their case and accents', () => {
		expect(matchesSearch('Révolution française, 1789', 'FRANCAISE revol')).toBe(true);
		expect(matchesSearch('Révolution française, 1789', 'revolution 1790')).toBe(false);
		expect(matchesSearch('أسئلةٌ عن التاريخ', 'التاريخ')).toBe(true);
	});

	it('finds letters typed without what is special about them', () => {
		expect(matchesSearch('Łódź i okolice', 'lodz')).toBe(true);
		expect(matchesSearch('Qızıl payız', 'qizil')).toBe(true);
		expect(matchesSearch('Straßen in Berlin', 'strassen')).toBe(true);
		expect(matchesSearch('L’eau et l’air', "l'eau")).toBe(true);
		expect(matchesSearch('مدرســة العلوم', 'مدرسه')).toBe(true);
	});
});
