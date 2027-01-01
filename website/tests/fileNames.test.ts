import { describe, expect, it } from 'bun:test';
import { findBeside, imageType, isOwnFile, safeFileName } from '../src/lib/files/fileNames';

describe('safeFileName', () => {
	it('drops what a file name cannot hold', () => {
		expect(safeFileName('AC/DC: a "quiz"?')).toBe('ACDC a quiz');
		expect(safeFileName('///')).toBe('fuiz');
	});

	it('does not hide the file, or outgrow what a name may be', () => {
		expect(safeFileName('...and then?')).toBe('and then');
		const long = safeFileName('测'.repeat(200));
		expect(new TextEncoder().encode(long).length).toBeLessThanOrEqual(200);
		expect(long).toMatch(/^测+$/);
	});
});

describe('archives made on a Mac', () => {
	it('ignores the copies it adds, and folders', () => {
		const paths = ['Quiz/', 'Quiz/config.toml', '__MACOSX/Quiz/._config.toml', 'Quiz/.DS_Store'];
		expect(paths.filter(isOwnFile)).toEqual(['Quiz/config.toml']);
		expect(isOwnFile('...and then.toml')).toBe(true);
	});

	it('finds the picture beside the quiz', () => {
		const paths = ['B/a.png', 'Quiz/config.toml', 'Quiz/a.png'];
		expect(findBeside(paths, 'Quiz/config.toml', 'a.png')).toBe('Quiz/a.png');
		expect(findBeside(['config.toml', 'images/a.png'], 'config.toml', 'a.png')).toBe(
			'images/a.png'
		);
		expect(findBeside(paths, 'Quiz/config.toml', 'gone.png')).toBeUndefined();
	});
});

describe('imageType', () => {
	it('knows every spelling of an extension', () => {
		expect(imageType('a.JPEG')).toBe('image/jpeg');
		expect(imageType('a.b.png')).toBe('image/png');
		expect(imageType('a.txt')).toBeUndefined();
	});
});
