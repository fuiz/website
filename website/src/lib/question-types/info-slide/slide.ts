import * as m from '$lib/paraglide/messages.js';
import type { SlideType } from '../common/slideType';

export const infoSlide: SlideType<'InfoSlide'> = {
	label: () => m.info_slide(),
	template: () => 'info-slide',
	isScored: () => false,
	// An info slide has no answers to be missing; what it can lack is anything
	// to show. Reusing `no_answers` here would tell the author to "Add answers"
	// on a slide that asks nothing.
	lint: ({ title, body, media }) =>
		!title.length && !body?.length && !media ? 'empty_slide' : undefined
};
