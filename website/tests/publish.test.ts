import { afterEach, expect, mock, spyOn, test } from 'bun:test';
import { parse } from 'smol-toml';
import type { Base64Media, IdlessFullFuizConfig } from '../src/lib/types';
import { filesOf, type QuizToPublish, sendQuiz } from '../src/routes/[[locale]]/publish/send';

const picture = (data: string): Base64Media => ({
	Image: { Base64: { data: `data:image/webp;base64,${data}`, alt: `Picture ${data}`, hash: data } }
});

const config: IdlessFullFuizConfig = {
	title: 'Two "twos"',
	slides: [
		{
			MultipleChoice: {
				title: '2 + 2?',
				media: picture('YQ=='),
				answer_mode: 'SingleAnswer',
				introduce_question: 5000,
				time_limit: 30000,
				points_awarded: 1000,
				answers: [
					{ content: { Text: '4' }, correct: true },
					{ content: { Text: '5' }, correct: false }
				]
			}
		}
	]
};
const quiz: QuizToPublish = { author: 'Someone', language: 'en', subjects: ['Math'], config };

test('the pictures are next to the quiz, under the names it has for them', () => {
	const { config: file, files } = filesOf({ ...quiz, cover: picture('Yg==') });
	expect(parse(file)).toMatchObject({
		author: 'Someone',
		subjects: ['Math'],
		cover: { url: 'Yg==.webp', alt: 'Picture Yg==' },
		config: { slides: [{ MultipleChoice: { media: { Image: { Url: { url: 'YQ==.webp' } } } } }] }
	});
	expect(files).toEqual({ 'YQ==.webp': 'YQ==', 'Yg==.webp': 'Yg==' });
});

test('no cover is not the same as saying nothing about it', () => {
	expect(parse(filesOf({ ...quiz, cover: null }).config).cover).toBe(false);
	expect(parse(filesOf(quiz).config).cover).toBeUndefined();
});

/** A server that answers in these pieces */
function answering(pieces: string[], status = 200) {
	const body = new ReadableStream({
		start(controller) {
			for (const piece of pieces) controller.enqueue(new TextEncoder().encode(piece));
			controller.close();
		}
	});
	return spyOn(globalThis, 'fetch').mockResolvedValue(new Response(body, { status }));
}
afterEach(() => mock.restore());

test('each step is told once it starts, however the lines come in', async () => {
	answering(['"keywords"\n"fo', 'rk"\n', '{"done":"https://gitlab.com/1"}\n']);
	const steps: string[] = [];
	expect(await sendQuiz(quiz, (step) => steps.push(step))).toBe('https://gitlab.com/1');
	expect(steps).toEqual(['keywords', 'fork']);
});

test('it failed when the server says so, stops halfway, or refuses', async () => {
	for (const pieces of [['"keywords"\n"failed"\n'], ['"keywords"\n']]) {
		answering(pieces);
		expect(sendQuiz(quiz, () => {})).rejects.toThrow('not published');
	}
	answering(['{"error":"git_auth_required"}'], 401);
	expect(sendQuiz(quiz, () => {})).rejects.toThrow('git_auth_required');
});
