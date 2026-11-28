import { describe, expect, it } from 'bun:test';
import {
	findFuizDirectories,
	fuizDirectories,
	fuizDirectoryOf,
	fuizIdOf,
	isFuizId
} from '../src/lib/libraryPaths';

const A = '0b6f3c2e-1d4a-4f6b-9c1e-2a3b4c5d6e7f';
const B = 'f9ca26f6-32e9-59c9-b835-77478e8aee86';

describe('library paths', () => {
	it('recognises fuiz ids', () => {
		expect(isFuizId(A)).toBe(true);
		expect(isFuizId('community')).toBe(false);
	});

	it('finds the fuiz directory of a file at any depth', () => {
		expect(fuizDirectoryOf(`${A}/config.toml`)).toBe(A);
		expect(fuizDirectoryOf(`community/${A}/config.toml`)).toBe(`community/${A}`);
		expect(fuizDirectoryOf(`generated/math/${B}/abc.webp`)).toBe(`generated/math/${B}`);
		expect(fuizDirectoryOf('README.md')).toBeUndefined();
		expect(fuizDirectoryOf('generated/README.md')).toBeUndefined();
		expect(fuizDirectoryOf(`community/${A}`)).toBeUndefined();
	});

	it('lists each changed fuiz directory once', () => {
		expect(
			fuizDirectories([
				`${A}/config.toml`,
				`community/${A}/config.toml`,
				`community/${A}/x.png`,
				'README.md'
			])
		).toEqual([A, `community/${A}`]);
	});

	it('gives the id of a fuiz directory', () => {
		expect(fuizIdOf(`generated/math/${B}`)).toBe(B);
		expect(fuizIdOf(A)).toBe(A);
	});

	it('finds fuiz directories inside grouping directories', async () => {
		const tree: Record<string, string[]> = {
			'': [A, 'community', 'generated', '.gitlab'],
			community: [`community/${B}`],
			generated: ['generated/math'],
			'generated/math': [],
			'.gitlab': ['.gitlab/issue_templates']
		};
		const listed: string[] = [];
		const list = async (path: string) => {
			listed.push(path);
			return tree[path] ?? [];
		};
		expect(await findFuizDirectories(list)).toEqual([A, `community/${B}`]);
		// fuiz directories and hidden ones aren't listed
		expect(listed).toEqual(['', 'community', 'generated', 'generated/math']);
	});
});
