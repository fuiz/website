import { env } from '$env/dynamic/public';
import { readArticle, type Said } from '$lib/help/readArticle';
import type { Article } from '$lib/help/search';
import { topics } from '$lib/help/topics';
import { limits } from '$lib/limits';
import { formatNumber } from '$lib/numbers';
import * as m from '$lib/paraglide/messages.js';
import { type Locale, localizeHref } from '$lib/paraglide/runtime';
import { slideTemplates } from '../../routes/[[locale]]/create/slideTemplates';

const sources = import.meta.glob<string>('/src/routes/**/help/*/+page.svelte', {
	query: '?raw',
	import: 'default',
	eager: true
});

type Message = (inputs: Record<string, string>, options?: { locale: Locale }) => string;
const messages = m as unknown as Record<string, Message>;

/** The help, to be searched: all it says, with the buttons as the page calls them */
export function helpArticles(): Article[] {
	const said: Said = {
		message: (key, inputs) => messages[key](inputs),
		english: (key, inputs) => messages[key](inputs, { locale: 'en' }),
		kind: (key) => {
			const label = slideTemplates.find((template) => template.key === key)?.label as Message;
			return { name: label({}), english: label({}, { locale: 'en' }) };
		},
		others: {
			address: env.PUBLIC_DISPLAY_PLAY_URL + localizeHref('/play'),
			'formatNumber(limits.fuiz.maxPlayerCount)': formatNumber(limits.fuiz.maxPlayerCount),
			'limits.fuiz.maxImageSize / 1_000_000': limits.fuiz.maxImageSize / 1_000_000,
			'limits.fuiz.multipleChoice.maxAnswerCount': limits.fuiz.multipleChoice.maxAnswerCount,
			'points(2000)': formatNumber(2000),
			'points(1000)': formatNumber(1000),
			'points(500)': formatNumber(500)
		}
	};
	return topics
		.flatMap((group) => group.topics)
		.map(({ slug, title, words }) => {
			const file = Object.keys(sources).find((path) => path.endsWith(`/help/${slug}/+page.svelte`));
			if (!file) throw new Error(`no article for ${slug}`);
			return { slug, title, words, parts: readArticle(sources[file], said) };
		});
}
