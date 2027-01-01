import * as m from '$lib/paraglide/messages.js';
import type { SlideType } from '../common/slideType';

export const freeText: SlideType<'FreeText'> = {
	label: ({ mode }) => (mode === 'OpenEnded' ? m.open_ended() : m.word_cloud()),
	template: ({ mode }) => (mode === 'OpenEnded' ? 'open-ended' : 'word-cloud'),
	isScored: () => false,
	// Not `no_answers`: the slide is fine, the budget just leaves nobody a turn.
	lint: ({ max_entries }) => (max_entries < 1 ? 'no_entries' : undefined)
};
