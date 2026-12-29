import { createOptionalContext } from '$lib/context';

const [getFirstScreen, setFirstScreen] = createOptionalContext<() => boolean>();

/** Given by the component that shows a game's screens: whether this is still the first of them. */
export const provideCameBack = setFirstScreen;

/**
 * Whether the screen being created is where the page was loaded again, rather than reached
 * from the one before. It then shows how things ended up, without revealing them once more.
 */
export function cameBack(): boolean {
	return getFirstScreen()?.() ?? false;
}
