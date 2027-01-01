import {
	type Fuiz,
	type FuizOptions,
	type HostView,
	type PlayerResponse,
	quizFrom,
	type Standing
} from '$lib/client';
import type { Standings } from '$lib/game/podium';
import * as m from '$lib/paraglide/messages.js';

/** What the results of the game are made of. This is also how they are kept, so it has to stay so. */
export type SummaryView = {
	kind: 'Summary';
	/** How many were right on each slide, and how many were not */
	stats: [number, number][];
	player_count: number;
	/** The points of each player or team, slide by slide */
	results: [string, number[]][];
	team_mapping: [string, string[]][];
	config: Fuiz;
	options: FuizOptions;
};

/** What is on screen: whatever the game is at, or why there is none to show, in words. */
export type Screen =
	| Exclude<HostView, { kind: 'Summary' }>
	| SummaryView
	| { kind: 'Error'; problem: string };

/** For a game played in a way that only a newer version knows. */
const PLAIN: FuizOptions = { random_names: null, show_answers: false, no_leaderboard: false };

export const screenFrom = (view: HostView): Screen =>
	view.kind === 'Summary'
		? {
				...view,
				stats: view.stats.map(({ right, missed }) => [right, missed]),
				results: view.results.map(({ name, points }) => [name, points]),
				team_mapping: view.team_mapping.map(({ name, members }) => [name, members]),
				config: quizFrom(view.config),
				options: view.options ?? PLAIN
			}
		: view;

export const standingsFrom = (standings: Standing[]): Standings =>
	standings.map(({ name, points }) => [name, points]);

/** "Ideas: a, b · Votes: c", without the part that is empty. */
function tookPart({ ideas, votes }: NonNullable<PlayerResponse['brainstorm']>): string {
	return [[m.phase_ideas(), ideas] as const, [m.votes(), votes] as const]
		.filter(([, list]) => list.length > 0)
		.map(([label, list]) => `${label}: ${list.join(', ')}`)
		.join(' · ');
}

export const responsesFrom = (list: PlayerResponse[]): { name: string; answer: string }[] =>
	list.map(({ name, answer, brainstorm }) => ({
		name,
		answer: brainstorm ? tookPart(brainstorm) : answer
	}));
