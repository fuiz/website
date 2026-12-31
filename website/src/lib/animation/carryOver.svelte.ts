import { tick } from 'svelte';
import { isStill, lookAround, settle } from './settle';

/**
 * Makes one screen carry on from the last. Screens that show the same things in other places
 * are components of their own, so what they share would jump. Whenever `screen` changes:
 *
 * - what has the same `data-keep="name"` on both moves from its old place, size and look to the
 *   new; with `data-stretch` it also changes shape, for plain bars and dots. Text is sized by its
 *   letters, and pictures and what has `data-keep-by="width"` by their width;
 * - what has `data-appear` and no such past fades in, one after the other where it is given
 *   numbers: `data-appear="2"`;
 * - a bar with `data-grow="up"` or `"end"` grows to its length, and what is beside it in its
 *   parent, like a number at its tip, moves along. Its `min-height` or `min-width` is the start;
 * - what has `data-drop` falls into place;
 * - a picture kept behind a button now, `data-holds="picture"`, shrinks into that button, and one
 *   that is gone for good fades away where the new screen has `data-replaces="picture"`.
 *
 * Only between screens of the same `scene`, such as those about one question, so coming back to
 * a game shows everything in place. Nothing waits for it: the new screen is there at once and can
 * be used, and a next change starts from wherever things have got to.
 *
 * Call it while the component that holds the screens is created.
 */
export function carryOver(
	screen: () => unknown,
	scene: () => unknown,
	root: () => ParentNode | undefined = () => document
) {
	let lastScene: unknown;
	let lastScreen: unknown;

	$effect.pre(() => {
		const now = screen();
		const nowScene = scene();
		const isNext = now !== lastScreen;
		const isSame = nowScene !== undefined && nowScene === lastScene;
		lastScreen = now;
		lastScene = nowScene;
		if (!isNext || !isSame || isStill()) return;

		const before = lookAround(root() ?? document);
		tick().then(() => settle(root() ?? document, before));
	});
}
