/** What a page is about: one quiz here, one in the library, or one report */
type Kind = 'quiz' | 'published' | 'report';

type Page = { kind: Kind; list?: true; cover?: true };

const pages: Record<string, Page> = {
	'/[[locale]]/create': { kind: 'quiz', list: true, cover: true },
	'/[[locale]]/quiz/[id]': { kind: 'quiz', cover: true },
	'/[[locale]]/quiz/[id]/edit': { kind: 'quiz' },
	'/[[locale]]/quiz/[id]/host': { kind: 'quiz' },
	'/[[locale]]/library': { kind: 'published', list: true, cover: true },
	'/[[locale]]/library/public/[id]': { kind: 'published', cover: true },
	'/[[locale]]/reports': { kind: 'report', list: true },
	'/[[locale]]/reports/[id]': { kind: 'report' }
};

export type Visit = { route: string | null; id: string | undefined };

export type Shared = {
	parts: ('cover' | 'title')[];
	/** The tile that stands for it, on whichever of the two is a list */
	tile?: string;
};

/** What two pages both show, if they are about the same thing. */
export function shared(from: Visit, to: Visit): Shared | undefined {
	const a = pages[from.route ?? ''];
	const b = pages[to.route ?? ''];
	if (!a || !b || (a.list && b.list)) return undefined;

	const parts: Shared['parts'] = a.cover && b.cover ? ['cover', 'title'] : ['title'];
	if (a.list || b.list) {
		const tile = a.list ? to.id : from.id;
		return a.kind === b.kind && tile ? { parts, tile } : undefined;
	}
	if (a.kind === b.kind)
		return from.id === to.id && from.route !== to.route ? { parts } : undefined;
	// A report and its quiz, or a quiz from the library and the copy just made of it
	return a.kind === 'quiz' || b.kind === 'quiz' ? { parts } : undefined;
}
