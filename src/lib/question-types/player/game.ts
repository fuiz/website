import { createOptionalContext } from '$lib/context';

/** The game a player's screen belongs to. */
export type PlayerGame = {
	readonly code: string;
	/** The question on now, if one is. */
	readonly slideIndex: number | undefined;
	/** Whether the game keeps score, and shows it. */
	readonly hasPoints: boolean;
};

/** `undefined` outside a game, like the demo pages. */
export const [getPlayerGame, setPlayerGame] = createOptionalContext<PlayerGame>();
