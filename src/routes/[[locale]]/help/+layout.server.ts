import { helpArticles } from '$lib/server/help';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = () => ({ articles: helpArticles() });
