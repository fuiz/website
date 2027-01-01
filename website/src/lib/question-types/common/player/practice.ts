import { createOptionalContext } from '$lib/context';

/** Going through a quiz alone, for the parts of a player's screen that differ from a game's. */
export type Practice = {
	/** The name of the quiz */
	readonly title: string;
	/** The page to go back to, already resolved */
	readonly leaveHref: string;
	/** How many slides have come so far, with this one */
	readonly at: number;
	readonly count: number;
	/** Goes on to the next slide. Absent while there is a question to answer. */
	readonly next: (() => void) | undefined;
	leave(event: MouseEvent): void;
};

/** `undefined` in a game, where the host goes on for everyone. */
export const [getPractice, setPractice] = createOptionalContext<Practice>();
