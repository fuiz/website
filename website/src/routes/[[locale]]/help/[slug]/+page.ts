import type { Component } from 'svelte';
import type { PageLoad } from './$types';

const files = import.meta.glob<Component>('$lib/help/pictures/*.svelte', { import: 'default' });

/** The article with its pictures, and none of the others */
export const load: PageLoad = async ({ data }) => {
	const names = data.blocks.flatMap((block) => (block.kind === 'picture' ? [block.name] : []));
	const pictures = await Promise.all(
		names.map(async (name) => [name, await files[`/src/lib/help/pictures/${name}.svelte`]()])
	);
	return { ...data, pictures: Object.fromEntries(pictures) as Record<string, Component> };
};
