import { remembered } from '$lib/remembered';

/** A quiz edited on two devices, whose other version is now a quiz of its own called `title` */
export type Kept = { id: number; title: string };

const KEY = 'kept_both';

function read(): Kept[] {
	try {
		const kept: unknown = JSON.parse(remembered.get(KEY) ?? '[]');
		return Array.isArray(kept) ? kept : [];
	} catch {
		return [];
	}
}

function write(kept: Kept[]): void {
	if (kept.length > 0) remembered.set(KEY, JSON.stringify(kept));
	else remembered.forget(KEY);
}

/** Notes it until it has been said, as it can happen on a page that doesn't. */
export function rememberKept(kept: Kept): void {
	write([...read(), kept]);
}

/** What there is to say, about one quiz or all of them, which is then said. */
export function takeKept(id?: number): string[] {
	const isAsked = (kept: Kept) => id === undefined || kept.id === id;
	const all = read();
	const asked = all.filter(isAsked);
	if (asked.length > 0) write(all.filter((kept) => !isAsked(kept)));
	return asked.map(({ title }) => title);
}
