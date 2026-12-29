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
