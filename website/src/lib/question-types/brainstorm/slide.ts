import * as m from '$lib/paraglide/messages.js';
import type { SlideType } from '../common/slideType';

export const brainstorm: SlideType<'Brainstorm'> = {
	label: () => m.brainstorm(),
	template: () => 'brainstorm',
	isScored: () => false,
	lint: ({ max_ideas_per_player }) => (max_ideas_per_player < 1 ? 'no_entries' : undefined)
};
