import { createContext } from 'svelte';
import type { Media } from '$lib/types';

/** A picture being read, or why it couldn't be */
export type PictureLoad = { readonly key: symbol; readonly error?: string };

/** Where a question's picture goes. It outlives the field the picture was picked in. */
export type PictureSlot = {
	load: PictureLoad | undefined;
	put: (media: Media) => void;
};

/** The `PictureSlot` of the question being edited */
export const [getPictureSlot, setPictureSlot] = createContext<PictureSlot>();
