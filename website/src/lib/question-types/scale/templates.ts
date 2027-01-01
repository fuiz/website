import { limits } from '$lib/limits';
import * as m from '$lib/paraglide/messages.js';
import Nps from '~icons/custom/slide-nps';
import Scale from '~icons/custom/slide-scale';
import type { SlideTemplate } from '../common/slideTemplate';

const usual = limits.fuiz.scale;

export const scale: SlideTemplate[] = [
	{
		key: 'scale',
		group: 'opinion',
		icon: Scale,
		label: m.scale,
		description: m.scale_desc,
		create: (id) => ({
			Scale: {
				title: '',
				introduce_question: usual.introduceQuestion,
				time_limit: usual.defaultTimeLimit,
				points_awarded: 0,
				min: 1,
				max: usual.defaultAgreementMax,
				style: 'Agreement',
				labels: {}
			},
			id
		})
	},
	{
		key: 'nps',
		group: 'opinion',
		icon: Nps,
		label: m.nps_scale,
		description: m.nps_scale_desc,
		// NPS is a scale with a fixed 0-10 range and its own reporting.
		create: (id) => ({
			Scale: {
				title: '',
				introduce_question: usual.introduceQuestion,
				time_limit: usual.defaultTimeLimit,
				points_awarded: 0,
				min: usual.npsMin,
				max: usual.npsMax,
				style: 'Nps',
				labels: { low: m.nps_low(), high: m.nps_high() }
			},
			id
		})
	}
];
