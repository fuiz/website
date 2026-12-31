import { placeShownAt } from '$lib/game/podium';
import { remembered } from '$lib/remembered';
import { getPointsAwarded } from '$lib/types';
import type { State } from '.';

/** Nobody gets a podium for nothing, which a leader without points gives away. */
export function hasPodium(
	score: { points: number; position?: number } | undefined
): score is { points: number; position: number } {
	return score?.position !== undefined && (score.position > 0 || score.points > 0);
}

/**
 * Whether the summary has to wait for a podium, which the host's screen shows ahead of its own
 * when the quiz ends on a slide without scores, like a poll, or is ended early on any slide.
 */
export function endsOnPodium(current: State | undefined, next: State): boolean {
	if (!('Game' in next && 'Summary' in next.Game)) return false;
	if (current === undefined || !('Slide' in current)) return false;
	// The last scores were the podium. Those between two questions were not.
	if ('Score' in current.Slide && current.index + 1 === current.count) return false;
	const { score, config } = next.Game.Summary;
	return hasPodium(score) && config.slides.some((slide) => getPointsAwarded(slide) > 0);
}

const OPENED = 'podium_opened';

/** When this player's game got to its podium. Codes are handed out again, but not players' ids. */
function openedAt(code: string): number | undefined {
	try {
		const kept: { player: string; at: number } | null = JSON.parse(
			sessionStorage.getItem(OPENED) ?? 'null'
		);
		return kept !== null && kept.player === remembered.get(code + '_play') ? kept.at : undefined;
	} catch {
		return undefined;
	}
}

/**
 * How long the podium still takes to get to a place. It carries on from where it was after a
 * refresh, as the host's screen does.
 */
export function podiumWait(code: string, place: number, score: number, now = Date.now()): number {
	let at = openedAt(code);
	if (at === undefined) {
		at = now;
		try {
			const player = remembered.get(code + '_play');
			sessionStorage.setItem(OPENED, JSON.stringify({ player, at }));
		} catch {
			// Storage is blocked, so a refresh waits all over again
		}
	}
	return Math.max(0, at + placeShownAt(place, score) - now);
}

/** Whether a podium may still be under way, for a page that was refreshed during it. */
export function podiumWaits(code: string, now = Date.now()): boolean {
	const at = openedAt(code);
	return at !== undefined && now < at + placeShownAt(0, 1);
}
