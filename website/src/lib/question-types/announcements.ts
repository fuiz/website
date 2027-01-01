import type { Coming } from '$lib/client';
import * as m from '$lib/paraglide/messages.js';
import type { SlideArtName } from './common/announcement/SlideArt.svelte';

/** What the screen before a question says of it */
type Announcement = {
	/** The type, by the name it has in the editor */
	label: string;
	/** What else is worth knowing before it starts */
	subtext?: string;
	/** Its drawing. Multiple choice has none, as it shows the symbols that the host picked. */
	art?: SlideArtName;
};

type ComingOf<K extends Coming['kind']> = Extract<Coming, { kind: K }>;

const announcements: { [K in Coming['kind']]: (coming: ComingOf<K>) => Announcement } = {
	MultipleChoice: ({ answer_mode }) => ({
		label: m.multiple_choice(),
		subtext: answer_mode === 'MultipleAnswers' ? m.multiple_answers() : m.single_answer()
	}),
	TypeAnswer: () => ({ label: m.short_answer(), art: 'short-answer' }),
	Slider: () => ({ label: m.slider(), art: 'slider' }),
	Pin: ({ scored }) =>
		scored
			? { label: m.pin_answer(), art: 'pin-answer' }
			: { label: m.drop_pin(), subtext: m.collect_opinions(), art: 'drop-pin' },
	Order: () => ({ label: m.puzzle(), art: 'ranking' }),
	Poll: () => ({ label: m.poll(), subtext: m.collect_opinions(), art: 'poll' }),
	Scale: ({ style }) => ({
		label: style === 'Nps' ? m.nps_scale() : m.scale(),
		subtext: m.collect_opinions(),
		art: style === 'Nps' ? 'nps' : 'scale'
	}),
	FreeText: ({ mode }) => ({
		label: mode === 'OpenEnded' ? m.open_ended() : m.word_cloud(),
		subtext: m.collect_opinions(),
		art: mode === 'OpenEnded' ? 'open-ended' : 'word-cloud'
	}),
	Brainstorm: () => ({
		label: m.brainstorm(),
		subtext: m.collect_opinions(),
		art: 'brainstorm'
	})
};

/** Looked up by its own kind, so the two fit, though TypeScript can't see that. */
export const announcementOf = (coming: Coming): Announcement =>
	(announcements[coming.kind] as (coming: Coming) => Announcement)(coming);
