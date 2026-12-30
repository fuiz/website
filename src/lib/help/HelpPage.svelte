<script lang="ts">
	import type { Snippet } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import PageHead from '$lib/layout/PageHead.svelte';
	import TypicalPage from '$lib/layout/TypicalPage.svelte';
	import Crumbs from '$lib/navigation/Crumbs.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { getLocale, localizeHref } from '$lib/paraglide/runtime';
	import ArrowRight from '~icons/ui/chevron-right';
	import HelpResults from './HelpResults.svelte';
	import HelpSearch from './HelpSearch.svelte';
	import { hrefOf } from './hrefOf';
	import { type Article, searchHelp } from './search';
	import TopicList from './TopicList.svelte';
	import { topics } from './topics';

	/** One thing explained, with the others beside it where there is room. */
	let { slug, description, children }: { slug: string; description: string; children: Snippet } =
		$props();

	const all = topics.flatMap((group) => group.topics);
	const at = $derived(all.findIndex((topic) => topic.slug === slug));
	const title = $derived(all[at]?.title ?? '');
	const next = $derived(all.at(at + 1));

	/** Of the list beside the article */
	let height = $state(0);

	let term = $state('');
	/** Of the layout around all of the help */
	const articles = $derived(page.data.articles as Article[]);
	const results = $derived(term.trim() ? searchHelp(articles, term) : undefined);

	function openFirst() {
		const first = results?.[0];
		if (!first) return;
		term = '';
		goto(resolve(localizeHref(hrefOf(first)) as '/'));
	}
</script>

<PageHead title={`${title} | Fuiz`} {description} canonicalPath={`/help/${slug}`} />

<TypicalPage>
	{#snippet bar()}
		<Crumbs parent={m.help()} href={resolve(localizeHref('/help'))} {title} lang="en" />
	{/snippet}
	<div class="columns">
				<nav bind:offsetHeight={height} style:--height="{height}px" aria-label={m.help()} lang="en" dir="ltr">
			<div class="search" lang={getLocale()}><HelpSearch bind:term onenter={openFirst} /></div>
			{#if results}
				<HelpResults {results} {term} short onopen={() => (term = '')} />
			{:else}
				{#each topics as group (group.name)}
					<h2>{group.name}</h2>
					<TopicList topics={group.topics} current={slug} />
				{/each}
			{/if}
		</nav>
		<!-- src/lib/help/README.md has the rules for what is in it.
		     Only in English so far, whatever the language of the page. -->
		<article lang="en" dir="ltr">
			{#if getLocale() !== 'en'}<p lang={getLocale()}>{m.english_only()}</p>{/if}
			{@render children()}
			{#if next}
				<a class="next" href={resolve(localizeHref(`/help/${next.slug}`))}>
					<next.icon height="1.35em" width="1.35em" aria-hidden="true" />
					{next.title}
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

	article > :global(p) {
		margin: 0 0 0.9em;
		text-wrap: pretty;
	}

	article > :global(h2) {
		margin: 1.5em 0 0.4em;
		font-family: var(--alternative-font);
		font-size: 1.45em;
		line-height: 1.2;
		text-wrap: balance;
		scroll-margin-top: 0.8em;
	}

	article > :global(h2:first-child) {
		margin-top: 0;
	}

	/* A button or a switch, by the name it has on the screen */
	article :global(b) {
		font-weight: 700;
	}

	article :global(dl) {
		margin: 1.1em 0;
	}

	article > :global(ul) {
		margin: 0 0 0.9em;
		padding-inline-start: 1.3em;
	}

	article :global(li + li) {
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
