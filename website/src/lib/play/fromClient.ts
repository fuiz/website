import { shownAnswer } from '$lib/answers';
import {
	type Fuiz,
	type NameProblem,
	type PlayerUpdate,
	type PlayerView,
	type Problem,
	quizFrom
} from '$lib/client';
import type { RecapEntry } from '$lib/feedback/recap/context';
import * as m from '$lib/paraglide/messages.js';

type ViewOf<Kind extends PlayerView['kind']> = Extract<PlayerView, { kind: Kind }>;

/** What the summary at the end is made of. This is also how it is kept, so it has to stay so. */
export type SummaryView = Omit<ViewOf<'Summary'>, 'config'> & { config: Fuiz };

/** What is on screen: whatever the game is at, or why there is none to show, in words. */
export type Screen =
	| Exclude<PlayerView, { kind: 'Error' | 'Summary' }>
	| SummaryView
	| { kind: 'Error'; problem: string };

function problemText(problem: Problem): string {
	switch (problem) {
		case 'Kicked':
			return m.you_were_kicked();
		case 'Ended':
			return m.game_ended();
		case 'Full':
			return m.game_full();
		case 'Locked':
			return m.game_locked();
		case 'Connection':
		case 'Other':
			return m.cannot_join();
	}
}

export function nameProblemText(problem: NameProblem): string {
	if (problem === 'Lost') return m.cannot_connect();
	switch (problem.Refused.reason) {
		case 'Used':
			return m.in_use();
		case 'Assigned':
			return m.have_name();
		case 'Empty':
			return m.cannot_empty();
		case 'Sinful':
			return m.inappropriate();
		case 'TooLong':
			return m.too_long();
		case 'Other':
			return '';
	}
}

export function screenFrom(view: PlayerView): Screen {
	if (view.kind === 'Error') return { kind: 'Error', problem: problemText(view.problem) };
	if (view.kind === 'Summary') return { ...view, config: quizFrom(view.config) };
	return view;
}

export const recapFrom = (entries: NonNullable<PlayerUpdate['recap']>): RecapEntry[] =>
	entries.map((entry) => ({
		...entry,
		choices:
			entry.choices?.map(({ content, correct }, index) => ({
				...shownAnswer(content, index),
				correct
			})) ?? null
	}));
