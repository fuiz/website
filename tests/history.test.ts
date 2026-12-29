import { describe, expect, it } from 'bun:test';
import { begin, record, redo, undo } from '../src/routes/[[locale]]/create/history';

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
