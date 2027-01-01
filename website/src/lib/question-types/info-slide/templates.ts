import { limits } from '$lib/limits';
import * as m from '$lib/paraglide/messages.js';
import Info from '~icons/custom/slide-info';
import type { SlideTemplate } from '../common/slideTemplate';

const usual = limits.fuiz.infoSlide;

export const infoSlide: SlideTemplate[] = [
	{
		key: 'info-slide',
		group: 'present',
		icon: Info,
		label: m.info_slide,
		description: m.info_slide_desc,
		create: (id) => ({
			InfoSlide: {
				title: '',
				body: undefined,
				duration: usual.defaultDuration
			},
			id
		})
	}
];
