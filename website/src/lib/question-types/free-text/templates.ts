import { limits } from '$lib/limits';
import * as m from '$lib/paraglide/messages.js';
import OpenEnded from '~icons/custom/slide-open-ended';
import WordCloud from '~icons/custom/slide-word-cloud';
import type { SlideTemplate } from '../common/slideTemplate';

const usual = limits.fuiz.freeText;

export const freeText: SlideTemplate[] = [
	{
		key: 'word-cloud',
		group: 'opinion',
		icon: WordCloud,
		label: m.word_cloud,
		description: m.word_cloud_desc,
		create: (id) => ({
			FreeText: {
				title: '',
				introduce_question: usual.introduceQuestion,
				time_limit: usual.defaultTimeLimit,
				points_awarded: 0,
				mode: 'WordCloud',
				max_entries: usual.wordCloudEntries,
				max_entry_length: usual.wordCloudEntryLength
			},
			id
		})
	},
	{
		key: 'open-ended',
		group: 'opinion',
		icon: OpenEnded,
		label: m.open_ended,
		description: m.open_ended_desc,
		create: (id) => ({
			FreeText: {
				title: '',
				introduce_question: usual.introduceQuestion,
				time_limit: usual.defaultTimeLimit,
				points_awarded: 0,
				mode: 'OpenEnded',
				max_entries: usual.openEndedEntries,
				max_entry_length: usual.openEndedEntryLength
			},
			id
		})
	}
];
