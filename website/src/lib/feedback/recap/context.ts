import { createOptionalContext } from '$lib/context';
import type { Choice } from './replyParts';

/** How a player's answer to a finished slide fared. */
export type RecapVerdict = 'Correct' | 'Partial' | 'Incorrect' | 'Unanswered' | 'Recorded';

/** One finished slide from the player's side, for their recap. */
export type RecapEntry = {
	index: number;
	/** The question's number as players count them, from 1. Info slides take none. */
	number: number;
	question: string;
	answer?: string | null;
	/** The teammate who gave the answer, when it is not the player's own. */
	answered_by?: string;
	correct_answer?: string | null;
	/** Why that is right, absent when the host wrote nothing. */
	explanation?: string;
	/** What there was to pick from, added here when the question was seen on this phone. */
	choices?: Choice[];
	/** The colours and symbols the items of an order had, in the right order, added here too. */
	symbols?: number[];
	/** Whether the slide has a right answer. Polls and other opinion slides do not. */
	graded: boolean;
	verdict: RecapVerdict;
	/** Absent when the game hides scores. */
	points?: number | null;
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
