import { describe, expect, it } from 'bun:test';
import JSZip from 'jszip';
import { parse } from 'smol-toml';
import { canonicalize } from '../src/lib/quiz/canonicalize';
import { createZip } from '../src/lib/quiz/downloadFuiz';
import { readFuiz } from '../src/lib/quiz/fuizFile';
import { type ImportProblems, loadFuizzes } from '../src/lib/quiz/importFuiz';
import { stringifyToml, urlifyBase64 } from '../src/lib/quiz/writeFuiz';
import type { IdlessFullFuizConfig } from '../src/lib/types';

const info = (title: string, media?: unknown) => ({ InfoSlide: { title, media } });
const picture = (data: string) => ({
	Image: { Base64: { data: `data:image/svg+xml;base64,${btoa(data)}`, alt: 'A' } }
});
const fuiz = (title: string, ...slides: unknown[]) => ({ title, slides }) as IdlessFullFuizConfig;
const toml = (config: IdlessFullFuizConfig) => stringifyToml(urlifyBase64(config)[0]);
const nothingWrong = (): ImportProblems => ({ failed: [], withoutPictures: [] });

describe('readFuiz', () => {
	it('takes every kind of slide back as it was written', () => {
		const q = { title: 'Q', introduce_question: 2000, time_limit: 30000, points_awarded: 1000 };
		const written = fuiz(
			'All',
			{ MultipleChoice: { ...q, answers: [{ content: { Text: 'A' }, correct: true }] } },
			{ TypeAnswer: { ...q, case_sensitive: false, answers: ['a'] } },
			{ Order: { ...q, axis_labels: {}, answers: ['a', 'b'] } },
			{ Slider: { ...q, range: { min: 0, max: 1, step: 0.1 }, correct: 0.5, tolerance: 0 } },
			{ Scale: { ...q, min: 1, max: 5, style: 'Agreement', labels: {} } },
			{ Poll: { ...q, answers: [{ Text: 'A' }] } },
			{ Pin: { ...q } },
			{ FreeText: { ...q, mode: 'WordCloud', max_entries: 1, max_entry_length: 4 } },
			{ Brainstorm: { title: 'B', points_awarded: 0, max_ideas_per_player: 1 } },
			{ InfoSlide: { title: 'I' } }
		);
		expect(readFuiz(parse(stringifyToml(written as never)))).toEqual(written as never);
	});

	it('fills in the labels a file may leave out', () => {
		const read = readFuiz({ title: 'T', slides: [{ Order: { title: 'O', answers: ['a'] } }] });
		expect(() => canonicalize(read)).not.toThrow();
	});

	it('gives a slider the step a file may leave out', () => {
		const read = readFuiz({
			title: 'T',
			slides: [{ Slider: { title: 'S', range: { min: 0, max: 9 } } }]
		});
		expect(read.slides[0]).toEqual({
			Slider: { title: 'S', range: { min: 0, max: 9, step: 1 } }
		} as never);
	});

	it('refuses what only looks like one', () => {
		for (const slide of [
			1,
			{},
			{ Unheard: { title: 'x' } },
			{ InfoSlide: {} },
			{ Order: { title: 'x' } },
			{ TypeAnswer: { title: 'x', answers: [1] } },
			{ MultipleChoice: { title: 'x', answers: ['a'] } },
			{ Slider: { title: 'x' } },
			{ Slider: { title: 'x', range: { min: 0 } } }
		]) {
			expect(() => readFuiz({ title: 'T', slides: [slide] })).toThrow();
		}
		expect(() => readFuiz({ title: 'T' })).toThrow();
	});
});

describe('loadFuizzes', () => {
	it('opens what is whole in an archive, and names what is not', async () => {
		const archive = new JSZip();
		archive.file('folder/good.toml', toml(fuiz('Good', info('Hi'))));
		archive.file('folder/bad.toml', 'name = "something else"');
		archive.file('worse.zip', 'not a zip');
		const problems = nothingWrong();
		const opened = await loadFuizzes(
			await archive.generateAsync({ type: 'blob' }),
			'all.zip',
			problems
		);
		expect(opened.map(({ title }) => title)).toEqual(['Good']);
		expect(problems.failed.sort()).toEqual(['bad.toml', 'worse.zip']);
	});

	it('opens a quiz taken out of its archive, without the pictures', async () => {
		const problems = nothingWrong();
		const text = toml(fuiz('Alone', info('Hi', picture('a'))));
		const [opened] = await loadFuizzes(new Blob([text]), 'config.toml', problems);
		expect(opened.slides).toHaveLength(1);
		expect(problems).toEqual({ failed: [], withoutPictures: ['config.toml'] });
	});

	it('does not know a picture by its file name', async () => {
		const [config, images] = urlifyBase64(fuiz('P', info('Hi', picture('a'))));
		const problems = nothingWrong();
		const [opened] = await loadFuizzes(
			await createZip(stringifyToml(config), images),
			'p.ZIP',
			problems
		);
		const media = (opened.slides[0] as { InfoSlide: { media: unknown } }).InfoSlide.media;
		expect(media).toEqual(picture('a'));
		expect(problems).toEqual(nothingWrong());
	});
});

describe('stringifyToml', () => {
	it('writes a file that can be read, whatever a text was cut off in', () => {
		const text = stringifyToml(fuiz('Party \ud83c') as never);
		expect(parse(text).title).toBe('Party \ufffd');
	});
});
