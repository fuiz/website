import { expect, test } from 'bun:test';
import { shared } from '../src/lib/animation/sharedParts';

const at = (route: string, id?: string) => ({ route: `/[[locale]]${route}`, id });

test('a tile and its page share the picture and the title, both ways', () => {
	const both = { parts: ['cover', 'title'], tile: '3' };
	expect(shared(at('/create'), at('/quiz/[id]', '3'))).toEqual(both as never);
	expect(shared(at('/quiz/[id]', '3'), at('/create'))).toEqual(both as never);
	expect(shared(at('/library'), at('/library/public/[id]', '3'))).toEqual(both as never);
});

test('pages without the picture only share the title', () => {
	expect(shared(at('/quiz/[id]', '3'), at('/quiz/[id]/edit', '3'))).toEqual({ parts: ['title'] });
	expect(shared(at('/quiz/[id]/edit', '3'), at('/create'))).toEqual({
		parts: ['title'],
		tile: '3'
	});
	expect(shared(at('/reports'), at('/reports/[id]', '2'))).toEqual({ parts: ['title'], tile: '2' });
	expect(shared(at('/reports/[id]', '2'), at('/quiz/[id]', '3'))).toEqual({ parts: ['title'] });
	expect(shared(at('/library/public/[id]', 'x'), at('/quiz/[id]/edit', '9'))).toEqual({
		parts: ['title']
	});
});

test('pages about different things share nothing', () => {
	expect(shared(at('/quiz/[id]', '3'), at('/quiz/[id]', '4'))).toBeUndefined();
	expect(shared(at('/quiz/[id]', '3'), at('/quiz/[id]/edit', '4'))).toBeUndefined();
	expect(shared(at('/create'), at('/reports'))).toBeUndefined();
	expect(shared(at('/create'), at('/reports/[id]', '3'))).toBeUndefined();
	expect(shared(at('/reports/[id]', '3'), at('/library/public/[id]', '3'))).toBeUndefined();
	expect(shared(at(''), at('/create'))).toBeUndefined();
	expect(shared({ route: null, id: undefined }, at('/create'))).toBeUndefined();
});
