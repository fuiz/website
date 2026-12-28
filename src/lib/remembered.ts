/**
 * What the browser remembers between visits, like the theme or which game this is the host
 * of. With cookies blocked, browsers throw on any use of `localStorage`, and a full one
 * refuses to take more; neither should keep anyone out of a game, so whatever can't be
 * stored is kept until the page closes instead.
 */
const unsaved = new Map<string, string>();

export const remembered = {
	get(key: string): string | undefined {
		const kept = unsaved.get(key);
		if (kept !== undefined) return kept;
		try {
			return localStorage.getItem(key) ?? undefined;
		} catch {
			return undefined;
		}
	},

	set(key: string, value: string) {
		try {
			localStorage.setItem(key, value);
			unsaved.delete(key);
		} catch {
			unsaved.set(key, value);
		}
	},

	forget(key: string) {
		unsaved.delete(key);
		try {
			localStorage.removeItem(key);
		} catch {
			// Nothing was stored to begin with
		}
	}
};
