import { getContext, setContext } from 'svelte';

const CAME_BACK = Symbol('came back');

/** Given by the component that shows a game's screens: whether this is still the first of them. */
export function provideCameBack(isFirstScreen: () => boolean) {
	setContext(CAME_BACK, isFirstScreen);
}

/**
 * Whether the screen being created is where the page was loaded again, rather than reached
 * from the one before. It then shows how things ended up, without revealing them once more.
 */
export function cameBack(): boolean {
	return getContext<(() => boolean) | undefined>(CAME_BACK)?.() ?? false;
}
