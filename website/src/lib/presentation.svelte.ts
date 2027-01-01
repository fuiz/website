import type { Presentation } from '$lib/client';
import { createOptionalContext } from '$lib/context';
import { resolveSymbolSet, type SymbolSet } from '$lib/symbols';

/** The presentation as components use it, with every name looked up. */
export type Look = {
	readonly symbols: SymbolSet;
};

const [getSetLook, setLook] = createOptionalContext<Look>();

/**
 * Sets how everything below looks. Takes a function, so it can change once the game says. A name
 * this page doesn't know, from a host who runs a newer version, gives the default.
 */
export function setPresentation(presentation: () => Presentation<string> | undefined) {
	const symbols = $derived(resolveSymbolSet(presentation()?.symbols));
	setLook({
		get symbols() {
			return symbols;
		}
	});
}

const defaultLook: Look = { symbols: resolveSymbolSet(undefined) };

/** How things should look here: as the host chose in a game, the default elsewhere. */
export function getLook(): Look {
	return getSetLook() ?? defaultLook;
}
