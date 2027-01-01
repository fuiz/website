<script lang="ts">
	import { resolve } from '$app/paths';
	import { formatNumber } from '$lib/language/numbers';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime';
	import { hrefOf } from './hrefOf';
	import type { Found } from './search';
	import { topics } from './topics';

	let {
		results,
		term,
		short = false,
		onopen
	}: {
		results: Found[];
		term: string;
		/** Without what each says, where there is little room */
		short?: boolean;
		onopen?: () => void;
	} = $props();

	const icons = new Map(
		topics.flatMap((group) => group.topics.map(({ slug, icon }) => [slug, icon] as const))
	);
</script>

<p class="sr-only" role="status">
	{results.length
		? m.help_found_count({ count: formatNumber(results.length) })
		: m.help_nothing_about({ term: term.trim() })}
</p>
{#if results.length}
	<ul role="list" class={{ short }}>
		{#each results as found (`${found.slug}#${found.id}`)}
			{const Icon = $derived(icons.get(found.slug))}
			<li>
				<a href={resolve(localizeHref(hrefOf(found)) as '/')} onclick={onopen}>
					<Icon height="1.25em" width="1.25em" aria-hidden="true" />
					<span class="words">
						<span class="title">{found.title}</span>
						{#if found.id}<span class="article">{found.article}</span>{/if}
						{#if !short}<span class="text">{found.text}</span>{/if}
					</span>
				</a>
			</li>
		{/each}
	</ul>
{:else}
	<p class="none" dir="auto">{m.help_nothing_about({ term: term.trim() })}</p>
{/if}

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
		gap: 0.65em;
		padding: 0.55em 0.65em;
		border-radius: 0.6em;
		color: inherit;
		line-height: 1.35;
		text-decoration: none;
	}

	a:hover {
		background: var(--hover);
	}

	a:focus-visible {
		outline: 2px solid var(--on-surface);
		outline-offset: -2px;
	}

	a > :global(svg) {
		flex: none;
	}

	.words {
		flex: 1;
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0.1em 0.6em;
		min-width: 0;
	}

	.title {
		font-weight: 500;
	}

	.article,
	.text {
		color: var(--on-surface-variant);
		font-size: 0.9em;
	}

	/* The article is told apart from its part by a line of its own where there is little room */
	.short .article {
		flex-basis: 100%;
	}

	.text {
		flex-basis: 100%;
		overflow: hidden;
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
	}

	@media (width <= 43.75rem) {
		.article {
			flex-basis: 100%;
		}
	}

	.none {
		margin: 0;
		padding: 0.55em 0.65em;
		overflow-wrap: anywhere;
	}
</style>
