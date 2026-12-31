import { describe, expect, it } from 'bun:test';
import { addIds, removeIds } from '../src/lib/ids';
import {
	addCreation,
	type Database,
	type ExportedFuiz,
	getCreation,
	getLocalCreations,
	markOf,
	replaceCreation,
	takeKept
} from '../src/lib/storage';
import type { Base64Media, IdlessFuizConfig } from '../src/lib/types';
import { newId } from '../src/lib/typing';
import { slideBody } from '../src/routes/[[locale]]/create/convert';
import { amend, begin, record, redo, undo } from '../src/routes/[[locale]]/create/history';
import { applyChange, changeOf, type Quiz } from '../src/routes/[[locale]]/create/mergeTabs';
import { memoryDatabase } from './memoryIndexedDB';

const question = (title: string, more = {}) => ({
	MultipleChoice: {
		title,
		introduce_question: 2000,
		time_limit: 30000,
		points_awarded: 1000,
		answers: ['Yes', 'No'].map((text, i) => ({ content: { Text: text }, correct: i === 0 })),
		...more
	}
});

const picture = (data: string, hash?: string): Base64Media => ({
	Image: { Base64: { data, alt: '', ...(hash && { hash }) } }
});

const quiz = (title: string, ...slides: (string | object)[]) =>
	({
		title,
		slides: slides.map((slide) => (typeof slide === 'string' ? question(slide) : slide))
	}) as ReturnType<typeof removeIds<Base64Media | undefined>>;

type Stored = ReturnType<typeof quiz>;

const titles = ({ slides }: IdlessFuizConfig | Quiz | Stored) =>
	slides.map((slide) => Object.values(slide).find((body) => body?.title !== undefined)?.title);

/** What becomes of a quiz changed in two tabs, the questions of this one keeping their ids. */
function merged(before: Stored, here: (quiz: Quiz) => void, theirs: Stored) {
	const base = addIds(before);
	const mine = structuredClone(base);
	here(mine);
	return applyChange(changeOf(base, structuredClone(theirs)), mine);
}

const rename = (at: number, title: string) => (quiz: Quiz) => {
	const slide = quiz.slides[at];
	if ('MultipleChoice' in slide) slide.MultipleChoice.title = title;
};

describe('a quiz changed in two tabs', () => {
	const before = quiz('Quiz', 'a', 'b', 'c');

	it('takes over what the other did when nothing was done here', () => {
		const theirs = quiz('Other', 'c', 'a', 'new');
		const { quiz: both, apart } = merged(before, () => {}, theirs);
		expect(removeIds(both)).toEqual(theirs);
		expect(apart).toBe(false);
	});

	it('keeps changes to different questions and to the title', () => {
		const { quiz: both, apart } = merged(
			before,
			rename(0, 'a here'),
			quiz('Named', 'a', 'b', 'c there')
		);
		expect([both.title, ...titles(both)]).toEqual(['Named', 'a here', 'b', 'c there']);
		expect(apart).toBe(false);
	});

	it('keeps the questions added in both, also at the same place', () => {
		const added = quiz('', 'here');
		const add = (quiz: Quiz) => {
			quiz.slides.push({ ...addIds(added).slides[0], id: 99 });
		};
		const { quiz: both, apart } = merged(before, add, quiz('Quiz', 'a', 'b', 'c', 'there'));
		expect(titles(both).toSorted()).toEqual(['a', 'b', 'c', 'here', 'there']);
		expect(titles(both).slice(0, 3)).toEqual(['a', 'b', 'c']);
		expect(new Set(both.slides.map(({ id }) => id)).size).toBe(5);
		expect(apart).toBe(false);
	});

	it('lets one tab move questions while the other changes, adds or deletes some', () => {
		const { quiz: both, apart } = merged(before, rename(0, 'a here'), quiz('Quiz', 'c', 'a', 'b'));
		expect(titles(both)).toEqual(['c', 'a here', 'b']);
		expect(apart).toBe(false);
		const swap = (quiz: Quiz) => quiz.slides.reverse();
		const other = merged(before, swap, quiz('Quiz', 'a', 'x', 'c'));
		expect(titles(other.quiz)).toEqual(['c', 'x', 'a']);
		expect(other.apart).toBe(false);
	});

	it('deletes a question deleted in one, but not when the other changed it', () => {
		const gone = quiz('Quiz', 'a', 'c');
		expect(titles(merged(before, rename(0, 'a here'), gone).quiz)).toEqual(['a here', 'c']);
		expect(titles(merged(before, rename(1, 'b here'), gone).quiz)).toEqual(['a', 'b here', 'c']);
		const remove = (quiz: Quiz) => quiz.slides.splice(1, 1);
		const changed = merged(before, remove, quiz('Quiz', 'a', 'b there', 'c'));
		expect(titles(changed.quiz)).toEqual(['a', 'b there', 'c']);
	});

	it('takes the text from one and the time from the other', () => {
		const theirs = quiz('Quiz', 'a', question('b', { time_limit: 5000 }), 'c');
		const { quiz: both, apart } = merged(before, rename(1, 'b here'), theirs);
		expect(both.slides[1]).toMatchObject({ MultipleChoice: { title: 'b here', time_limit: 5000 } });
		expect(apart).toBe(false);
	});

	it('says so when both changed the same thing, and keeps the one here', () => {
		const { quiz: both, apart } = merged(
			before,
			rename(1, 'here'),
			quiz('Quiz', 'a', 'there', 'c')
		);
		expect(titles(both)).toEqual(['a', 'here', 'c']);
		expect(apart).toBe(true);
		const named = merged(
			before,
			(quiz) => void Object.assign(quiz, { title: 'Here' }),
			quiz('There', 'a', 'b', 'c')
		);
		expect([named.quiz.title, named.apart]).toEqual(['Here', true]);
		const same = merged(before, rename(1, 'same'), quiz('Quiz', 'a', 'same', 'c'));
		expect(same.apart).toBe(false);
	});

	it('does not take a picture for changed when only its sum was worked out', () => {
		const mine = quiz('Quiz', question('a', { media: picture('data:,x') }));
		const theirs = quiz(
			'Quiz',
			question('a', { media: picture('data:,x', 'sum'), time_limit: 5000 })
		);
		const { apart, quiz: both } = merged(mine, rename(0, 'here'), theirs);
		expect(apart).toBe(false);
		expect(both.slides[0]).toMatchObject({ MultipleChoice: { title: 'here', time_limit: 5000 } });
	});

	it('takes in one that was made from an earlier version than the last', () => {
		const first = addIds(before);
		const mine = structuredClone(first);
		rename(0, 'a here')(mine);
		const change = changeOf(first, quiz('Quiz', 'a', 'b', 'c there'));
		expect(titles(applyChange(change, mine).quiz)).toEqual(['a here', 'b', 'c there']);
	});

	it('works in a browser that cannot search what a set holds', () => {
		const { prototype } = Iterator;
		const { find } = prototype;
		Reflect.deleteProperty(prototype, 'find');
		try {
			const { quiz: both } = merged(before, rename(0, 'a here'), quiz('Quiz', 'a', 'b', 'x'));
			expect(titles(both)).toEqual(['a here', 'b', 'x']);
		} finally {
			Object.defineProperty(prototype, 'find', { value: find, configurable: true, writable: true });
		}
	});

	it('loses nothing whatever is done in both, and ends with the same in both', () => {
		let seed = 1;
		const random = (below: number) => {
			seed = (seed * 48271) % 2147483647;
			return seed % below;
		};
		const kinds = [
			question,
			(title: string) => ({ InfoSlide: { title, body: '', duration: null } })
		];
		const plain = (quiz: Quiz): Stored => JSON.parse(JSON.stringify(removeIds(quiz)));
		const written = (quiz: Quiz) => JSON.stringify(quiz).match(/[AB]\d+;/g) ?? [];
		let words = 0;
		const edit = (quiz: Quiz, who: string) => {
			const { slides } = quiz;
			const text = `${who}${words++};`;
			const at = random(Math.max(1, slides.length));
			const what = slides.length === 0 ? 0 : random(6);
			if (what === 0) {
				const [added] = addIds({ title: '', slides: [kinds[random(2)](text)] } as Stored).slides;
				slides.splice(random(slides.length + 1), 0, { ...added, id: newId() });
			} else if (what === 1) slides.splice(at, 1);
			else if (what === 2) slides.splice(random(slides.length), 0, ...slides.splice(at, 1));
			else if (what === 3) slides.splice(at, 0, { ...structuredClone(slides[at]), id: newId() });
			else if (what === 4) quiz.title = text;
			else slideBody(slides[at]).title = text;
		};
		for (let round = 0; round < 2000; round++) {
			const titled = Array.from({ length: random(5) }, (_, i) => kinds[random(2)](`q${i}`));
			const base = addIds(quiz('Quiz', ...titled));
			const [mine, theirs] = [structuredClone(base), structuredClone(base)];
			for (let i = random(4); i > 0; i--) edit(mine, 'A');
			for (let i = random(4); i > 0; i--) edit(theirs, 'B');
			const { quiz: both, apart } = applyChange(changeOf(base, plain(theirs)), mine);
			const wanted = [...written(mine), ...(apart ? [] : written(theirs))];
			const there = new Set<string>(written(both));
			expect(wanted.filter((text) => !there.has(text))).toEqual([]);
			expect(new Set(both.slides.map(({ id }) => id)).size).toBe(both.slides.length);
			const back = applyChange(changeOf(theirs, plain(both)), theirs);
			expect(back.apart).toBe(false);
			expect(plain(back.quiz)).toEqual(plain(both));
		}
	});

	it('undoes only what was done here', () => {
		const base = addIds(before);
		const named = structuredClone(base);
		rename(0, 'a here')(named);
		const change = changeOf(named, quiz('Quiz', 'a here', 'b there', 'c', 'new'));
		let steps = amend(record(begin(base), named), (state) => applyChange(change, state).quiz);
		expect(titles(steps.current)).toEqual(['a here', 'b there', 'c', 'new']);
		steps = undo(steps);
		expect(titles(steps.current)).toEqual(['a', 'b there', 'c', 'new']);
		expect(titles(redo(steps).current)).toEqual(['a here', 'b there', 'c', 'new']);
	});

	it('leaves out a step that is no longer one', () => {
		const steps = record(begin(1), 2);
		expect(amend(steps, () => 3)).toEqual(begin(3));
	});
});

describe('saving over a version that is no longer the one there', () => {
	const fuiz = (title: string, versionId: number): ExportedFuiz => ({
		uniqueId: 'a',
		versionId,
		lastEdited: versionId,
		config: quiz(title, 'a')
	});

	it('stores nothing, unless the version there is the one it was made from', async () => {
		const db: Database = { local: memoryDatabase().database, availableProviders: [] };
		const id = await addCreation(fuiz('First', 0), db);
		const [mine, theirs] = [fuiz('Mine', 1), { ...fuiz('Theirs', 1), lastEdited: 9 }];
		const first = markOf(fuiz('First', 0));
		expect(await replaceCreation(id, theirs, db, first)).toEqual({ done: true });
		expect(await replaceCreation(id, mine, db, first)).toEqual({ done: false });
		expect((await getCreation(id, db))?.config.title).toBe('Theirs');

		const kept = await replaceCreation(id, fuiz('Mine', 2), db, markOf(theirs), theirs);
		expect(kept).toEqual({ done: true, kept: 'Theirs (other version)' });
		// The list of quizzes tells of it, once
		expect(takeKept(id)).toEqual(['Theirs (other version)']);
		expect(takeKept()).toEqual([]);
		const all = await getLocalCreations(db);
		expect(all.map(({ title }) => title).toSorted()).toEqual(['Mine', 'Theirs (other version)']);
	});
});
