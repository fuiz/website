<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import HelpResults from '$lib/help/HelpResults.svelte';
	import HelpSearch from '$lib/help/HelpSearch.svelte';
	import { hrefOf } from '$lib/help/hrefOf';
	import { icons } from '$lib/help/icons';
	import Named from '$lib/help/Named.svelte';
	import Pieces from '$lib/help/Pieces.svelte';
	import { searchHelp } from '$lib/help/search';
	import TopicList from '$lib/help/TopicList.svelte';
	import { topics } from '$lib/help/topics';
	import PageHead from '$lib/layout/PageHead.svelte';
	import TypicalPage from '$lib/layout/TypicalPage.svelte';
	import Crumbs from '$lib/navigation/Crumbs.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime';
	import ArrowRight from '~icons/ui/chevron-right';

	/** One thing explained, with the others beside it where there is room. */
	let { data } = $props();

	const all = topics.flatMap((group) => group.topics);
	const next = $derived(all[all.findIndex(({ slug }) => slug === data.slug) + 1]);

	/** Of the list beside the article */
	let height = $state(0);

	let term = $state('');
	const results = $derived(
		term.trim() ? searchHelp(data.articles, term, data.emptyWords) : undefined
	);

	function openFirst() {
		const first = results?.[0];
		if (!first) return;
		term = '';
		goto(resolve(localizeHref(hrefOf(first)) as '/'));
	}
</script>

<PageHead
	title={`${data.title} | Fuiz`}
	description={data.description}
	canonicalPath={`/help/${data.slug}`}
/>

<TypicalPage>
	{#snippet bar()}
		<Crumbs parent={m.help()} href={resolve(localizeHref('/help'))} title={data.title} />
	{/snippet}
	<div class="columns">
		<nav bind:offsetHeight={height} style:--height="{height}px" aria-label={m.help()}>
			<div class="search"><HelpSearch bind:term onenter={openFirst} /></div>
			{#if results}
				<HelpResults {results} {term} short onopen={() => (term = '')} />
			{:else}
				{#each topics as group (group.name)}
					<h2>{data.groups[group.name]}</h2>
					<TopicList topics={group.topics} titles={data.titles} current={data.slug} />
				{/each}
			{/if}
		</nav>
		<!-- Written in src/lib/help/articles. The README beside them has the rules. -->
		<article>
			{#each data.blocks as block, index (`${data.slug}-${index}`)}
				{#if block.kind === 'heading'}
					<h2 id={block.id}>{block.text}</h2>
				{:else if block.kind === 'text'}
					<p><Pieces pieces={block.pieces} /></p>
				{:else if block.kind === 'list'}
					<ul>
						{#each block.items as pieces, item (item)}<li><Pieces {pieces} /></li>{/each}
					</ul>
				{:else if block.kind === 'entries'}
					<dl>
						{#each block.entries as { id, name, pieces } (id)}
							{const icon = $derived(icons[id])}
							{#if icon}<Named {id} {icon} {name}><Pieces {pieces} /></Named>{/if}
						{/each}
					</dl>
				{:else}
					{const Picture = $derived(data.pictures[block.name])}
					<Picture />
				{/if}
			{/each}
			{#if next}
				<a class="next" href={resolve(localizeHref(`/help/${next.slug}`))}>
					<next.icon height="1.35em" width="1.35em" aria-hidden="true" />
					{data.titles[next.slug]}
					<span class="on"><ArrowRight height="1.2em" width="1.2em" aria-hidden="true" /></span>
				</a>
			{/if}
		</article>
	</div>
</TypicalPage>

<style>
	.columns {
		display: grid;
		grid-template-columns: 17em minmax(0, 35em);
		align-items: start;
		gap: 3.5em;
		padding: 0.6em 0 2em;
	}

	nav {
		position: sticky;
		/* Taller than the window, it goes along until its end is in sight */
		top: min(1em, 100dvh - var(--height) - 1em);
		/* Its words in line with the logo */
		margin-inline-start: -0.65em;
	}

	nav h2 {
		margin: 1.1em 0.72em 0.3em;
		color: var(--on-surface-variant);
		font-size: 0.9em;
		font-weight: 600;
		line-height: 1.3;
	}

	.search {
		margin: 0 0.65em 0.9em;
	}

	/* All of them in sight on a laptop */
	nav :global(li a) {
		padding-block: 0.36em;
	}

	article {
		line-height: 1.6;
	}

	article > p {
		margin: 0 0 0.9em;
		text-wrap: pretty;
	}

	article > h2 {
		margin: 1.5em 0 0.4em;
		font-family: var(--alternative-font);
		font-size: 1.45em;
		line-height: 1.2;
		text-wrap: balance;
		scroll-margin-top: 0.8em;
	}

	article > h2:first-child {
		margin-top: 0;
	}

	/* A button or a switch, by the name it has on the screen */
	article :global(b) {
		font-weight: 700;
	}

	dl {
		margin: 1.1em 0;
	}

	article > ul {
		margin: 0 0 0.9em;
		padding-inline-start: 1.3em;
	}

	article li + li {
		margin-top: 0.35em;
	}

	/* Addresses to copy */
	article :global(code) {
		font-family: inherit;
		font-weight: 700;
		overflow-wrap: anywhere;
	}

	/* The game itself, not to be used here */
	article :global(.shown) {
		margin: 1.1em 0 1.3em;
		padding: 1.4em 1em;
		border: 1px solid var(--outline);
		border-radius: 1rem;
		background: var(--surface-raised);
		box-shadow: var(--raised-shadow);
	}

	/* Only where the list of all of them isn't beside it */
	.next {
		display: none;
		align-items: center;
		gap: 0.7em;
		margin-top: 2.6em;
		padding: 0.9em 1em;
		border-radius: 0.8rem;
		background: var(--surface-raised);
		box-shadow: var(--raised-shadow);
		color: inherit;
		font-weight: 600;
		line-height: 1.3;
		text-decoration: none;
	}

	.next:hover {
		background: color-mix(in srgb, var(--on-surface) 5%, var(--surface-raised));
	}

	.next:focus-visible {
		outline: 2px solid var(--on-surface);
		outline-offset: 2px;
	}

	.on {
		display: flex;
		margin-inline-start: auto;
	}

	@media (width <= 56rem) {
		.columns {
			display: block;
		}

		nav {
			display: none;
		}

		.next {
			display: flex;
		}
	}

	@media print {
		.columns {
			display: block;
		}

		nav,
		.next {
			display: none;
		}
	}
</style>
