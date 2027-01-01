import * as m from '$lib/paraglide/messages.js';
import type { SlideType } from '../common/slideType';

export const scale: SlideType<'Scale'> = {
	label: ({ style }) => (style === 'Nps' ? m.nps_scale() : m.scale()),
	template: ({ style }) => (style === 'Nps' ? 'nps' : 'scale'),
	isScored: () => false,
	lint: ({ min, max }) => (max <= min ? 'empty_range' : undefined)
};
