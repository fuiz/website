import { env } from '$env/dynamic/public';
import { type LookUp, partsOf, readArticle, type Written } from '$lib/help/article';
import type { Article } from '$lib/help/search';
import { topics } from '$lib/help/topics';
import { limits } from '$lib/limits';
import { formatNumber } from '$lib/numbers';
import * as m from '$lib/paraglide/messages.js';
import { getLocale, type Locale, localizeHref } from '$lib/paraglide/runtime';
import { slideTemplates } from '../../routes/[[locale]]/create/slideTemplates';

const files = import.meta.glob<string>('$lib/help/articles/*/*.md', {
	query: '?raw',
	import: 'default'
});

type Message = (inputs: Record<string, string>, options?: { locale: Locale }) => string;
const messages = m as unknown as Record<string, Message | undefined>;

/** What an article can have between braces besides the messages */
const values: Record<string, () => string | number> = {
	address: () => env.PUBLIC_DISPLAY_PLAY_URL + localizeHref('/play'),
	max_players: () => formatNumber(limits.fuiz.maxPlayerCount),
	max_picture_mb: () => limits.fuiz.maxImageSize / 1_000_000,
	max_answers: () => limits.fuiz.multipleChoice.maxAnswerCount,
	points_2000: () => formatNumber(2000),
	points_1000: () => formatNumber(1000),
	points_500: () => formatNumber(500)
};

const lookUp: LookUp = (key, inputs, english) => {
	if (key in values) return String(values[key]());
	const kind = slideTemplates.find((template) => `kind:${template.key}` === key);
	const message = kind ? (kind.label as Message) : messages[key];
	if (!message) throw new Error(`nothing to read out for {${key}}`);
	return english ? message(inputs, { locale: 'en' }) : message(inputs);
};

/** One of the files in `articles/`, in the language of the page */
export async function readHelp(name: string): Promise<Written> {
	const path = `/src/lib/help/articles/${getLocale()}/${name}.md`;
	const source = await files[path]?.();
	if (source === undefined) throw new Error(`${path} is missing`);
	return readArticle(source, lookUp);
}

/** All that the help says, to be searched */
export const helpArticles = (): Promise<Article[]> =>
	Promise.all(
		topics
			.flatMap((group) => group.topics)
			.map(async ({ slug }) => {
				const article = await readHelp(slug);
				const { title, words } = article.fields;
				return { slug, title, words, parts: partsOf(article) };
			})
	);
