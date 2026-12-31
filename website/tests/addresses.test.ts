import { afterEach, describe, expect, it, mock } from 'bun:test';

const env: Record<string, string> = {};
mock.module('$env/dynamic/public', () => ({ env }));
const { gameSocketUrl, gameUrl, imagesUrl } = await import('../src/lib/addresses');

afterEach(() => {
	for (const name of Object.keys(env)) delete env[name];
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
