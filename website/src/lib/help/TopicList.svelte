<script lang="ts">
	import { resolve } from '$app/paths';
	import { localizeHref } from '$lib/paraglide/runtime';
	import type { Topic } from './topics';

	let {
		topics,
		titles,
		current
	}: { topics: Topic[]; titles: Record<string, string>; current?: string } = $props();
</script>

<ul role="list">
	{#each topics as { icon: Icon, slug } (slug)}
		<li>
			<a
				href={resolve(localizeHref(`/help/${slug}`))}
				aria-current={slug === current ? 'page' : undefined}
			>
				<Icon height="1.25em" width="1.25em" aria-hidden="true" />{titles[slug]}
			</a>
		</li>
	{/each}
</ul>

<style>
	ul {
		display: grid;
		gap: 0.15em;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	a {
		display: flex;
		align-items: center;
		gap: 0.65em;
		padding: 0.5em 0.65em;
		border-radius: 0.6em;
		color: inherit;
		font-weight: 600;
		line-height: 1.3;
		text-decoration: none;
	}

	li :global(svg) {
		flex: none;
	}

	a:hover {
		background: var(--hover);
	}

	a:focus-visible {
		outline: 2px solid var(--on-surface);
		outline-offset: -2px;
	}

	a[aria-current] {
		background: var(--surface-container-high);
	}
</style>
