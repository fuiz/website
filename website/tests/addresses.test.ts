import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { gameSocketUrl, gameUrl, imagesUrl } from '../src/lib/addresses';

const { env } = process;
const names = ['PUBLIC_PLAY_URL', 'PUBLIC_BACKEND_URL', 'PUBLIC_CORKBOARD_URL'];
const before = names.map((name) => env[name]);

beforeEach(() => {
	for (const name of names) delete env[name];
});

afterEach(() => {
	names.forEach((name, i) => {
		if (before[i] === undefined) delete env[name];
		else env[name] = before[i];
	});
});

describe('addresses', () => {
	it('has every server where the website is', () => {
		env.PUBLIC_PLAY_URL = 'https://fuiz.org';
		expect(gameUrl('/add')).toBe('https://fuiz.org/api/game/add');
		expect(gameSocketUrl('12345', 'none')).toBe('wss://fuiz.org/api/game/watch/12345/none');
		expect(imagesUrl('/upload')).toBe('https://fuiz.org/api/images/upload');
	});

	it('goes by the variables for servers that are elsewhere', () => {
		env.PUBLIC_PLAY_URL = 'http://localhost:5173';
		env.PUBLIC_BACKEND_URL = 'http://localhost:8080';
		env.PUBLIC_CORKBOARD_URL = 'http://localhost:5040';
		expect(gameUrl('/add')).toBe('http://localhost:8080/add');
		expect(gameSocketUrl('12345', 'none')).toBe('ws://localhost:8080/watch/12345/none');
		expect(imagesUrl('/upload')).toBe('http://localhost:5040/upload');
	});
});
