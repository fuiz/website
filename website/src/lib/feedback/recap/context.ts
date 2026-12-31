import type { RecapEntry as FinishedSlide, Verdict } from '$lib/client';
import { createOptionalContext } from '$lib/context';
import type { Choice } from './replyParts';

/** How a player's answer to a finished slide fared. */
export type RecapVerdict = Verdict;

/** One finished slide from the player's side, for their recap. */
export type RecapEntry = Omit<FinishedSlide, 'choices'> & {
	/** What there was to pick from, unless this phone wasn't there for the question. */
	choices: Choice[] | null;
};

/**
 * The player's recap as every player screen sees it: the finished slides, and
 * which of them, if any, is open in place of the game.
 */
export type Recap = {
	readonly entries: RecapEntry[];
	/** The slide index open in place of the game, or `undefined` for the game. */
	readonly viewing: number | undefined;
	/** Whether the player still owes an answer on screen, which the recap must not pull them away from. */
	readonly locked: boolean;
	/** Whether the player is on a team, whose first answer is the one that counts. */
	readonly inTeam: boolean;
	view(index: number | undefined): void;
};

/** `undefined` outside a game, like the demo pages. */
export const [getRecap, setRecap] = createOptionalContext<Recap>();
