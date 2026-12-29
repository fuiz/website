import { afterEach, describe, expect, it } from 'bun:test';
import type { State } from '../src/routes/[[locale]]/host';
import {
	answersSoFar,
	clearOldGames,
	gameEnd,
	gameResults
} from '../src/routes/[[locale]]/host/answersSoFar';
import {
	handleBrainstormMessage,
	handleGameMessage,
	handleMultipleChoiceMessage,
	handleOrderMessage,
	handlePollMessage,
	handleTypeAnswerMessage,
	isForPlayers
} from '../src/routes/[[locale]]/host/messageHandler';

const media = { Image: { Url: { url: 'a.png', alt: '' } } };
const synced = { index: 4, count: 9, question: 'Which one?', media, duration: 5000 };

describe('a host who connects in the middle of a slide', () => {
	it('gets the question, its picture and where the game is', () => {
		const { newState } = handlePollMessage(
			{ AnswersAnnouncement: { ...synced, answers: [{ Text: 'A' }], answered_count: 7 } },
			{ currentState: undefined }
		);
		expect(newState).toMatchObject({
			index: 4,
			count: 9,
			Slide: { Poll: 'AnswersAnnouncement', question: 'Which one?', media, answered_count: 7 }
		});
	});

	it('gets the ideas already on the board', () => {
		const { newState } = handleBrainstormMessage(
			{ IdeasAnnouncement: { ...synced, ideas: ['Zoo'], max_ideas: 3, max_idea_length: 9 } },
			{ currentState: undefined }
		);
		expect(newState).toMatchObject({ index: 4, Slide: { ideas: ['Zoo'] } });
	});

	it("doesn't get the picture of the slide shown before", () => {
		const currentState: State = {
			index: 3,
			count: 9,
			Slide: { MultipleChoice: 'AnswersResults', question: 'Earlier', media }
		};
		const { newState } = handleMultipleChoiceMessage(
			{ AnswersResults: { ...synced, media: null, answers: [], results: [] } },
			{ currentState }
		);
		expect(newState).toMatchObject({ index: 4, Slide: { question: 'Which one?' } });
		expect((newState as { Slide: { media?: unknown } }).Slide.media).toBeUndefined();
	});
});

describe('updates in the middle of a slide', () => {
	it('keep its question and picture', () => {
		const currentState: State = {
			index: 2,
			count: 9,
			Slide: { Poll: 'QuestionAnnouncement', question: 'Which one?', media }
		};
		const { newState } = handlePollMessage(
			{ AnswersAnnouncement: { duration: null, answers: [] } },
			{ currentState }
		);
		expect(newState).toMatchObject({
			index: 2,
			count: 9,
			Slide: { question: 'Which one?', media, answered_count: 0 }
		});
	});

	it('count who has put things in order or typed an answer', () => {
		const order: State = { index: 1, count: 2, Slide: { Order: 'AnswersAnnouncement' } };
		expect(handleOrderMessage({ AnswersCount: 3 }, { currentState: order }).newState).toMatchObject(
			{
				index: 1,
				Slide: { Order: 'AnswersAnnouncement', answered_count: 3 }
			}
		);
		const typed: State = {
			index: 1,
			count: 2,
			Slide: { TypeAnswer: 'QuestionAnnouncement', accept_answers: true }
		};
		expect(
			handleTypeAnswerMessage({ AnswersCount: 3 }, { currentState: typed }).newState
		).toMatchObject({ Slide: { accept_answers: true, answered_count: 3 } });
	});
});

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
		gameResults.save('123', { Error: 'stands in for the results' });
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
		const results: State = { Error: 'stands in for the results' };
		gameResults.save('123', results);
		expect(gameResults.load('123')).toEqual(results);
		expect(gameResults.load('456')).toBeUndefined();
		answersSoFar.forget('123');
		expect(answersSoFar.load('123')).toEqual({});
		expect(gameEnd.load('123')).toBeUndefined();
		expect(gameResults.load('123')).toBeUndefined();
		expect(answersSoFar.load('456')).toEqual({ 1: [] });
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
		const { newPlayerResponses } = handleGameMessage(
			{
				PlayerResponses: [
					{ name: 'Mia', answer: 'Zoo', brainstorm: { ideas: ['Park', 'Museum'], votes: ['Zoo'] } },
					{ name: 'Ben', answer: '', brainstorm: { ideas: [], votes: [] } },
					{ name: 'Zoe', answer: 'Paris' }
				]
			},
			{
				code: '1',
				currentState: undefined,
				watcherId: undefined,
				bindableGameInfo: { volumeOn: false, locked: false }
			}
		);
		expect(newPlayerResponses).toEqual([
			{ name: 'Mia', answer: 'Ideas: Park, Museum · Votes: Zoo' },
			{ name: 'Ben', answer: '' },
			{ name: 'Zoe', answer: 'Paris' }
		]);
	});
});

describe('a host whose code has gone to another game', () => {
	it('is told apart by what only players hear', () => {
		expect(isForPlayers({ Game: 'NameChoose' })).toBe(true);
		expect(isForPlayers({ Game: { CannotJoin: 'Locked' } })).toBe(true);
		expect(isForPlayers({ Game: { NameAssign: 'Swift Fox' } })).toBe(true);
	});

	it('is not mistaken for one who still runs the game', () => {
		expect(isForPlayers({ Game: { WaitingScreen: [] } })).toBe(false);
		expect(isForPlayers({ Game: { PlayerJoined: 'NameChoose' } })).toBe(false);
		expect(isForPlayers({ Poll: { AnswersCount: 1 } })).toBe(false);
	});
});

describe('a host who reloads with the teams up', () => {
	it('knows at once that the names are of teams, not players', () => {
		const result = handleGameMessage(
			{ TeamDisplay: ['Quick Foxes'] },
			{
				code: '123',
				currentState: undefined,
				watcherId: undefined,
				bindableGameInfo: { volumeOn: true, locked: false }
			}
		);
		expect(result).toMatchObject({ newTeamMode: true, teamsFormed: true });
	});
});
