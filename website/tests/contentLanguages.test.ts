import { describe, expect, it } from 'bun:test';
import {
	localizedLanguageName,
	matchesLanguage,
	nativeLanguageName
} from '../src/lib/language/contentLanguages';

describe('finding a language', () => {
	it('goes by its own name, its name here, and its code', () => {
		expect(matchesLanguage('deutsch', 'de', 'en')).toBe(true);
		expect(matchesLanguage('Germ', 'de', 'en')).toBe(true);
		expect(matchesLanguage('de', 'de', 'en')).toBe(true);
		expect(matchesLanguage('french', 'de', 'en')).toBe(false);
	});

	it('does without accents, on either side', () => {
		expect(matchesLanguage('francais', 'fr', 'en')).toBe(true);
		expect(matchesLanguage('Français', 'fr', 'en')).toBe(true);
		expect(matchesLanguage('espanol', 'es', 'en')).toBe(true);
	});

	it('finds everything with nothing typed', () => {
		expect(matchesLanguage('  ', 'pl', 'en')).toBe(true);
	});
});

describe('names of languages in themselves', () => {
	it('names the language and not its country', () => {
		expect(nativeLanguageName('id')).toBe('Bahasa Indonesia');
		expect(nativeLanguageName('zh-cn')).toBe('简体中文');
		expect(nativeLanguageName('zh-tw')).toBe('繁體中文');
	});

	it('tells the two kinds of Chinese apart in the site language too', () => {
		expect(localizedLanguageName('zh-cn', 'en')).toBe('Simplified Chinese');
		expect(localizedLanguageName('zh-tw', 'de')).toBe('Chinesisch (traditionell)');
	});
});
