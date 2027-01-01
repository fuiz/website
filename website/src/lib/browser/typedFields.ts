import { deLocalizeUrl } from '$lib/paraglide/runtime';

/**
 * Another language loads the page again, which empties its fields. What was typed in these, like
 * a name on the way into a game, is kept for the page that follows. Answers and what is being
 * published keep themselves, and an answer from here could end up in the next question.
 */
const KEY = 'typed_fields';
const FIELDS = ['code', 'name', 'search', 'teammate-search'];

/** Some fields only show up once a game answers; after that nobody waits for them any more. */
const WAIT_MS = 10_000;

type Typed = { path: string; at: number; fields: Record<string, string> };

const thisPage = () => {
	const { pathname, search } = deLocalizeUrl(location.href);
	return pathname + search;
};

export function keepTypedFields() {
	const fields: Record<string, string> = {};
	for (const id of FIELDS) {
		const field = document.getElementById(id);
		if (field instanceof HTMLInputElement && field.value) fields[id] = field.value;
	}
	try {
		if (Object.keys(fields).length === 0) sessionStorage.removeItem(KEY);
		else
			sessionStorage.setItem(
				KEY,
				JSON.stringify({ path: thisPage(), at: Date.now(), fields } satisfies Typed)
			);
	} catch {
		// Storage is blocked, so they are typed again
	}
}

function takeKept(): Map<string, string> {
	try {
		const kept: Typed | null = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
		sessionStorage.removeItem(KEY);
		if (!kept || kept.path !== thisPage() || Date.now() - kept.at > 60_000) return new Map();
		return new Map(Object.entries(kept.fields));
	} catch {
		return new Map();
	}
}

/** Puts them back, each as its field shows up, unless there is something in it already. */
export function restoreTypedFields() {
	const kept = takeKept();
	if (kept.size === 0) return undefined;
	const path = thisPage();
	const restore = () => {
		// Another page can have a field called the same
		if (thisPage() !== path) return stop();
		for (const [id, value] of kept) {
			const field = document.getElementById(id);
			if (!(field instanceof HTMLInputElement)) continue;
			kept.delete(id);
			if (field.value) continue;
			field.value = value;
			field.dispatchEvent(new Event('input', { bubbles: true }));
		}
		if (kept.size === 0) stop();
	};
	const observer = new MutationObserver(restore);
	const timer = setTimeout(() => stop(), WAIT_MS);
	const stop = () => {
		observer.disconnect();
		clearTimeout(timer);
	};
	observer.observe(document.body, { childList: true, subtree: true });
	restore();
	return stop;
}
