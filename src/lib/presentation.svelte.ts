import { getContext, setContext } from 'svelte';
import { resolveSymbolSet, type SymbolSet } from './symbols';

/**
 * How a game looks, chosen by the host for every screen in it, as the game
 * server relays it. Each value is a name this client may not know, if the host
 * runs a newer version, and then the default is used.
 *
 * Only for what the screens have to agree on. What suits one viewer, like the
 * dark theme or reduced motion, stays on their device and never comes from here.
 */
export type Presentation = {
	symbols?: string | null;
};

/** The presentation as components use it, with every name looked up. */
export type Look = {
	readonly symbols: SymbolSet;
};

const key = Symbol('presentation');

/** Sets how everything below looks. Takes a function, so it can change once the game says. */
export function setPresentation(presentation: () => Presentation | undefined) {
	const symbols = $derived.by(() => resolveSymbolSet(presentation()?.symbols));
	setContext<Look>(key, {
		get symbols() {
			return symbols;
		}
	});
}

const defaultLook: Look = { symbols: resolveSymbolSet(undefined) };

/** How things should look here: as the host chose in a game, the default elsewhere. */
export function getLook(): Look {
	return getContext<Look | undefined>(key) ?? defaultLook;
}
