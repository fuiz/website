import { describe, expect, it } from 'bun:test';
import {
	libraryQueryString,
	libraryQuestion,
	readLibraryQuery
} from '../src/lib/library/libraryQuery';

const available = ['de', 'en', 'fr'];
const read = (search: string, site = 'en') =>
	readLibraryQuery(new URLSearchParams(search), site, available);

describe('library query', () => {
	it('defaults to the site language when the library has it', () => {
		expect(read('').languages).toEqual(['en']);
		expect(read('', 'pl').languages).toEqual([]);
		expect(read('lang=all').languages).toEqual([]);
		expect(read('lang=fr,xx').languages).toEqual(['fr']);
	});

	it('keeps only known subjects and grades', () => {
		const query = read('subject=Science&subject=Nope&grade=University&community=1&q=rivers');
		expect(query).toMatchObject({
			term: 'rivers',
			subjects: ['Science'],
			grades: ['University'],
			community: true
		});
	});

	it('takes no notice of extra spaces', () => {
		expect(read('q=+the++sun+').term).toBe('the sun');
		expect(libraryQueryString({ ...read(''), term: ' the  sun ' }, 'en', available)).toBe(
			'?q=the+sun'
		);
	});

	it('writes the language only when it is not the default', () => {
		const string = (search: string, site = 'en') =>
			libraryQueryString(read(search, site), site, available);
		expect(string('q=rivers')).toBe('?q=rivers');
		expect(string('lang=all')).toBe('?lang=all');
		expect(string('lang=de&subject=Math')).toBe('?subject=Math&lang=de');
		expect(string('', 'pl')).toBe('');
	});
});

describe('default language', () => {
	const portuguese = ['de', 'en', 'pt'];
	const query = (search: string) =>
		readLibraryQuery(new URLSearchParams(search), 'pt-br', portuguese);

	it('falls back to another variant of the site language', () => {
		expect(query('').languages).toEqual(['pt']);
		expect(query('lang=all').languages).toEqual([]);
	});

	it('leaves that variant out of the URL, and says when it is not wanted', () => {
		expect(libraryQueryString(query(''), 'pt-br', portuguese)).toBe('');
		expect(libraryQueryString({ ...query(''), languages: [] }, 'pt-br', portuguese)).toBe(
			'?lang=all'
		);
	});
});

it('the library is told the language, and the subject that goes by the name typed in it', () => {
	const ask = (search: string) => `${libraryQuestion(new URLSearchParams(search), 'de')}`;
	expect(ask('q=geschichte+&community=1')).toBe(
		'q=geschichte+&community=1&locale=de&named=History'
	);
	expect(ask('q=histoire')).toBe('q=histoire&locale=de');
	expect(ask('')).toBe('locale=de');
});
