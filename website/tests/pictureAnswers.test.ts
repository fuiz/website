import { describe, expect, it } from 'bun:test';
import { parse } from 'smol-toml';
import { answerText, isBlank, shownAnswer, withText } from '../src/lib/answers';
import { convertSlide } from '../src/lib/editor/convert';
import { replyParts } from '../src/lib/feedback/recap/replyParts';
import { lintProblems } from '../src/lib/question-types/slides';
import { canonicalize } from '../src/lib/quiz/canonicalize';
import { createZip } from '../src/lib/quiz/downloadFuiz';
import { readFuiz } from '../src/lib/quiz/fuizFile';
import { type ImportProblems, loadFuizzes } from '../src/lib/quiz/importFuiz';
import { stringifyToml, urlifyBase64 } from '../src/lib/quiz/writeFuiz';
import {
	allMedia,
	type IdlessFullFuizConfig,
	type Media,
	mapIdlessSlidesMediaSync,
	type Slide
} from '../src/lib/types';

const picture = (alt: string, data = alt): Media => ({
	Image: { Base64: { data: `data:image/svg+xml;base64,${btoa(data)}`, alt, hash: data } }
});
const q = { introduce_question: 2000, time_limit: 30000, points_awarded: 1000 };
const quiz = () =>
	({
		title: 'Flags',
		slides: [
			{
				MultipleChoice: {
					...q,
					title: 'Which?',
					media: picture('map'),
					answers: [
						{ content: { Media: picture('France') }, correct: true },
						{ content: { Text: 'Neither' }, correct: false },
						{ content: { Media: picture('', 'it') }, correct: false }
					]
				}
			},
			{
				Poll: {
					...q,
					title: 'Best?',
					answers: [{ content: { Media: picture('Japan') } }, { content: { Text: 'None' } }]
				}
			}
		]
	}) as unknown as IdlessFullFuizConfig;

describe('an answer that is a picture', () => {
	it('goes by its words, or by its place without any', () => {
		expect(answerText({ Media: picture('France') })).toBe('France');
		expect(shownAnswer({ Media: picture(' ') }, 2).text).toBe('#3');
		expect(isBlank({ Media: picture('') })).toBe(false);
		expect(isBlank({ Text: ' ' })).toBe(true);
	});

	it('keeps the picture when its words change', () => {
		expect(withText({ Media: picture('a', 'x') }, 'b')).toEqual({ Media: picture('b', 'x') });
	});

	it('is found and changed along with the pictures of questions', () => {
		const [first, second] = quiz().slides;
		expect(allMedia(first)).toHaveLength(3);
		expect(allMedia(second)).toHaveLength(1);
		const names = mapIdlessSlidesMediaSync(quiz(), (media) => media && 'seen');
		expect(allMedia(names.slides[0])).toEqual(['seen', 'seen', 'seen']);
	});

	it('is no problem without words', () => {
		expect(lintProblems(quiz() as never)).toEqual([]);
	});

	it('stays as it is when a quiz is brought into shape', () => {
		const { slides } = canonicalize(quiz());
		expect(slides[0]).toEqual(quiz().slides[0]);
		expect(allMedia(slides[1])).toEqual(allMedia(quiz().slides[1]));
	});

	it('comes back out of a file', async () => {
		const [config, images] = urlifyBase64(quiz());
		expect(readFuiz(parse(stringifyToml(config)))).toEqual(config as never);

		const problems: ImportProblems = { failed: [], withoutPictures: [] };
		const file = await createZip(stringifyToml(config), images);
		const [read] = await loadFuizzes(file, 'q.zip', problems);
		expect(problems).toEqual({ failed: [], withoutPictures: [] });
		expect(read.slides.flatMap((slide) => allMedia(slide))).toHaveLength(4);
	});

	it('goes from a quiz into a poll', () => {
		const answers = [{ content: { Media: picture('France') }, correct: true, id: 0 }];
		const from = { MultipleChoice: { ...q, title: 'Q', answers }, id: 1 } as unknown as Slide;
		const to = { Poll: { ...q, title: '', answers: [] }, id: 1 } as unknown as Slide;
		const poll = convertSlide(from, to, 8);
		expect('Poll' in poll && poll.Poll.answers[0].content).toEqual({ Media: picture('France') });
	});

	it('stands apart from others in a reply without a comma', () => {
		const choices = ['France', 'Italy'].map((text, i) => ({
			text,
			media: picture(text),
			correct: i === 0
		}));
		expect(replyParts('France, Italy', 'France', choices)?.[1].text).toBe(' ');
	});
});
