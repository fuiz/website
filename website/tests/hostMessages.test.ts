import { afterEach, describe, expect, it } from 'bun:test';
import { addIds } from '../src/lib/quiz/ids';
import {
	answersSoFar,
	clearOldGames,
	gameEnd,
	gameResults
} from '../src/routes/[[locale]]/host/answersSoFar';
import { responsesFrom, type SummaryView } from '../src/routes/[[locale]]/host/fromClient';

const results: SummaryView = {
	kind: 'Summary',
	stats: [[1, 2]],
	player_count: 2,
	results: [['Quick Foxes', [900]]],
	team_mapping: [['Quick Foxes', ['Mia', 'Ben']]],
	config: {
		title: 'Quiz',
		slides: [{ Poll: { title: '?', points_awarded: 0, answers: [{ Text: 'A' }] } }]
	},
	options: { random_names: null, show_answers: false, no_leaderboard: false }
};

describe('answersSoFar', () => {
	const stores = {
		localStorage: new Map<string, string>(),
		sessionStorage: new Map<string, string>()
	};
	const names = ['localStorage', 'sessionStorage'] as const;
	const originals = names.map((name) => Object.getOwnPropertyDescriptor(globalThis, name));
	afterEach(() => {
		names.forEach((name, i) => {
			const original = originals[i];
			if (original) Object.defineProperty(globalThis, name, original);
			else Reflect.deleteProperty(globalThis, name);
			stores[name].clear();
		});
	});

	function install() {
		for (const name of names) {
			const stored = stores[name];
			const methods = {
				getItem: (key: string) => stored.get(key) ?? null,
				setItem: (key: string, value: string) => void stored.set(key, value),
				removeItem: (key: string) => void stored.delete(key)
			};
			const value = new Proxy(methods, {
				ownKeys: () => [...stored.keys()],
				getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true })
			});
			Object.defineProperty(globalThis, name, { value, configurable: true });
		}
	}

	it('leaves nothing for another tab once the game is over', () => {
		install();
		answersSoFar.save('123', 0, [{ name: 'Mia', answer: 'A' }]);
		gameResults.save('123', results);
		expect([...stores.localStorage]).toEqual([['games_kept', '{}']]);
		expect(answersSoFar.load('123')).toEqual({ 0: [{ name: 'Mia', answer: 'A' }] });
	});

	it('brings back every slide of this game and no other', () => {
		install();
		answersSoFar.save('123', 0, [{ name: 'Mia', answer: 'A' }]);
		answersSoFar.save('123', 2, []);
		answersSoFar.save('456', 1, []);
		gameEnd.save('123', { playedAt: 5, savedId: 1 });
		expect(answersSoFar.load('123')).toEqual({ 0: [{ name: 'Mia', answer: 'A' }], 2: [] });
		expect(gameEnd.load('123')).toEqual({ playedAt: 5, savedId: 1 });
		gameResults.save('123', results);
		expect(gameResults.load('123')).toEqual(results);
		expect(gameResults.load('456')).toBeUndefined();
		answersSoFar.forget('123');
		expect(answersSoFar.load('123')).toEqual({});
		expect(gameEnd.load('123')).toBeUndefined();
		expect(gameResults.load('123')).toBeUndefined();
		expect(answersSoFar.load('456')).toEqual({ 1: [] });
	});

	it('still knows results that were kept before 2027', () => {
		install();
		const { kind: _, ...rest } = results;
		const Summary = {
			...rest,
			results: { 'Quick Foxes': [900] },
			team_mapping: { 'Quick Foxes': ['Mia', 'Ben'] },
			config: addIds(results.config)
		};
		stores.sessionStorage.set('123_results', JSON.stringify({ Game: { Summary } }));
		expect(gameResults.load('123')).toEqual(results);
	});

	it('lets go of a game from the day before', () => {
		install();
		answersSoFar.save('123', 0, []);
		answersSoFar.save('456', 0, []);
		const day = 25 * 60 * 60 * 1000;
		stores.localStorage.set(
			'games_kept',
			JSON.stringify({ 123: Date.now() - day, 456: Date.now() })
		);
		clearOldGames();
		expect(answersSoFar.load('123')).toEqual({});
		expect(answersSoFar.load('456')).toEqual({ 0: [] });
	});

	it('keeps them in the tab when there is no more room for them outside it', () => {
		install();
		stores.localStorage.set = () => {
			throw new Error('full');
		};
		try {
			answersSoFar.save('123', 0, [{ name: 'Mia', answer: 'A' }]);
			expect(answersSoFar.load('123')).toEqual({ 0: [{ name: 'Mia', answer: 'A' }] });
			answersSoFar.forget('123');
			expect(answersSoFar.load('123')).toEqual({});
		} finally {
			stores.localStorage = new Map();
		}
	});

	it('carries on when storage is blocked', () => {
		Object.defineProperty(globalThis, 'localStorage', {
			get() {
				throw new Error('blocked');
			},
			configurable: true
		});
		answersSoFar.save('123', 0, []);
		answersSoFar.forget('123');
		expect(answersSoFar.load('123')).toEqual({});
		expect(gameEnd.load('123')).toBeUndefined();
	});
});

describe('who answered what', () => {
	it('has both the ideas and the votes of a brainstorm', () => {
		expect(
			responsesFrom([
				{ name: 'Mia', answer: 'Zoo', brainstorm: { ideas: ['Park', 'Museum'], votes: ['Zoo'] } },
				{ name: 'Ben', answer: '', brainstorm: { ideas: [], votes: [] } },
				{ name: 'Zoe', answer: 'Paris' }
			])
		).toEqual([
			{ name: 'Mia', answer: 'Ideas: Park, Museum · Votes: Zoo' },
			{ name: 'Ben', answer: '' },
			{ name: 'Zoe', answer: 'Paris' }
		]);
	});
});
