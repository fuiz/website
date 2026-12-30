import { createContext } from 'svelte';
import type { FoundPicture } from './pictureSearch';

/** What a picture is looked for: where it goes, and beside what the search opens */
export type PictureRequest = {
	beside: HTMLElement;
	/** Whether the search covers it rather than opening under it */
	over?: boolean;
	/** What to look for to begin with */
	words: string;
	onpick: (file: Promise<Blob>, words: string) => void;
};

/** Opens the search for free pictures, or `undefined` on a site without one */
export const [getFindPicture, setFindPicture] =
	createContext<() => ((request: PictureRequest) => void) | undefined>();

/** The picture itself, larger than it is among the results */
export async function fetchPicture({ large }: FoundPicture): Promise<Blob> {
	const response = await fetch(large, { referrerPolicy: 'origin' });
	if (!response.ok) throw new Error(`Failed to get a picture: ${response.status}`);
	return await response.blob();
}
