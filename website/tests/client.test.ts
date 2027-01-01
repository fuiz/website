import { beforeAll, describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { HostSession, PlayerSession } from '../src/lib/client';
import { initSync } from '../src/lib/client/generated/client';
import { nameProblemText, recapFrom, screenFrom } from '../src/lib/play/fromClient';
import { screenFrom as hostScreenFrom } from '../src/routes/[[locale]]/host/fromClient';

/**
 * What the client makes of messages is tested where it is written, in client/tests. This is
 * about what the website makes of the client.
 */
beforeAll(() => {
	initSync({
		module: readFileSync(new URL('../src/lib/client/generated/client_bg.wasm', import.meta.url))
	});
});

describe('a player', () => {
	const hear = (...messages: unknown[]) => {
		const session = new PlayerSession('12345', undefined);
		return messages.map((message) => session.receive(JSON.stringify(message), 0));
	};

	test('reads in their language what is wrong', () => {
		const wrong = (message: unknown) => {
			const { view } = hear({ Game: message })[0];
			if (view?.kind === 'NameChoose') return view.error && nameProblemText(view.error);
			const screen = view && screenFrom(view);
			return screen?.kind === 'Error' ? screen.problem : undefined;
		};
		expect(wrong('Kicked')).toBe('You were removed from the quiz');
		expect(wrong({ CannotJoin: 'MaximumPlayers' })).toBe('This quiz is full');
		expect(wrong({ NameError: 'Used' })).toBe('Name taken');
		expect(wrong('NameChoose')).toBeNull();
	});

	test('answers with what was picked', () => {
		const session = new PlayerSession('12345', undefined);
		const open = { index: 0, count: 1, question: '?', media: null, duration: null, answers: [] };
		session.receive(JSON.stringify({ Poll: { AnswersAnnouncement: open } }), 0);
		expect(session.answer({ Pick: 1 }, 0).send).toBe('{"Player":{"IndexAnswer":1}}');
	});

	test('can look back at the choices, pictures included', () => {
		const picture = { Media: { Image: { Corkboard: { id: 'abc', alt: '' } } } };
		const [, { recap }] = hear(
			{
				MultipleChoice: {
					AnswersResults: {
						index: 0,
						count: 2,
						question: '?',
						media: null,
						answers: [{ Text: 'A' }, picture],
						results: [
							{ count: 1, correct: false },
							{ count: 0, correct: true }
						]
					}
				}
			},
			{
				Game: {
					RecapEntry: { index: 0, number: 1, question: '?', graded: true, verdict: 'Correct' }
				}
			}
		);
		expect(recapFrom(recap ?? [])[0].choices).toEqual([
			{ text: 'A', correct: false },
			{ text: '#2', media: picture.Media, correct: true }
		]);
	});
});

describe('a host', () => {
	test('gets the results the way they have always been kept', () => {
		const known = { InfoSlide: { title: 'Hi', body: null, media: null, duration: null } };
		const Host = {
			stats: [
				[1, 2],
				[0, 0]
			],
			player_count: 3,
			results: [['Mia', [500, 0]]],
			team_mapping: [['Quick Foxes', ['Mia', 'Ben']]],
			config: { title: 'T', slides: [known, { Hologram: {} }] },
			options: { random_names: 'Newer' }
		};
		const { view } = new HostSession().receive(JSON.stringify({ Game: { Summary: { Host } } }));
		expect(view && hostScreenFrom(view)).toMatchObject({
			kind: 'Summary',
			...Host,
			// What only a newer version knows leaves something plain in its place.
			config: { title: 'T', slides: [known, { InfoSlide: { title: '' } }] },
			options: { random_names: null }
		});
	});
});
