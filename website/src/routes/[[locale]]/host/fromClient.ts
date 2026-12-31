import type { HostView, PlayerResponse } from '$lib/client';
import * as m from '$lib/paraglide/messages.js';

/** What is on screen: whatever the game is at, or why there is none to show, in words. */
export type Screen = HostView | { kind: 'Error'; problem: string };

/** What the results of the game are made of. */
export type SummaryView = Extract<HostView, { kind: 'Summary' }>;

/** "Ideas: a, b · Votes: c", without the part that is empty. */
function tookPart({ ideas, votes }: NonNullable<PlayerResponse<string>['brainstorm']>): string {
	return [[m.phase_ideas(), ideas] as const, [m.votes(), votes] as const]
		.filter(([, list]) => list.length > 0)
		.map(([label, list]) => `${label}: ${list.join(', ')}`)
		.join(' · ');
}

export const responsesFrom = (list: PlayerResponse<string>[]): { name: string; answer: string }[] =>
	list.map(({ name, answer, brainstorm }) => ({
		name,
		answer: brainstorm ? tookPart(brainstorm) : answer
	}));
