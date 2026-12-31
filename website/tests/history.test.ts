import { describe, expect, it } from 'bun:test';
import { begin, record, redo, undo, whereChanged } from '../src/routes/[[locale]]/create/history';

const quiz = (...titles: string[]) => ({ slides: titles.map((title) => ({ title })) });

describe('undo history', () => {
	it('goes back and forth', () => {
		let steps = record(record(begin(quiz('a')), quiz('a', 'b')), quiz('b'));
		steps = undo(steps);
		expect(steps.current).toEqual(quiz('a', 'b'));
		steps = undo(undo(steps));
		expect(steps.current).toEqual(quiz('a'));
		steps = redo(steps);
		expect(steps.current).toEqual(quiz('a', 'b'));
		expect(redo(redo(steps)).current).toEqual(quiz('b'));
	});

	it('forgets what was undone once something else changes', () => {
		const steps = record(undo(record(begin(quiz('a')), quiz('b'))), quiz('c'));
		expect(steps.future).toHaveLength(0);
		expect(undo(steps).current).toEqual(quiz('a'));
	});

	it('takes no step for the same state', () => {
		const steps = begin(quiz('a'));
		expect(record(steps, quiz('a'))).toBe(steps);
	});

	it('keeps a limited number of steps', () => {
		let steps = begin(0);
		for (let i = 1; i <= 150; i++) steps = record(steps, i);
		expect(steps.past).toHaveLength(100);
		expect(steps.past[0]).toBe(50);
	});
});

describe('which question to show after undoing', () => {
	const list = (...items: string[]) => items.map((item) => ({ id: item[0], text: item }));
	const before = list('a', 'b', 'c', 'd');

	it('goes to the one that is different, or that came or went', () => {
		expect(whereChanged(before, list('a', 'b', 'c2', 'd'), 0)).toBe(2);
		expect(whereChanged(before, list('a', 'b', 'x', 'c', 'd'), 0)).toBe(2);
		expect(whereChanged(before, list('a', 'b', 'c'), 3)).toBe(2);
		expect(whereChanged(before, [], 3)).toBe(0);
	});

	it('stays when many are different, as after they all got the same times', () => {
		expect(whereChanged(before, list('a2', 'b2', 'c', 'd2'), 2)).toBe(2);
	});

	it('goes along with the one that is moved back', () => {
		expect(whereChanged(before, list('b', 'c', 'd', 'a'), 0)).toBe(3);
		expect(whereChanged(before, list('b', 'c', 'd', 'a'), 1)).toBe(3);
		expect(whereChanged(before, list('b', 'a', 'c', 'd'), 1)).toBe(0);
	});
});
