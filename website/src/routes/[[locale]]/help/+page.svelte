<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import HelpResults from '$lib/help/HelpResults.svelte';
	import HelpSearch from '$lib/help/HelpSearch.svelte';
	import { hrefOf } from '$lib/help/hrefOf';
	import Pieces from '$lib/help/Pieces.svelte';
	import { searchHelp } from '$lib/help/search';
	import TopicList from '$lib/help/TopicList.svelte';
	import { topics } from '$lib/help/topics';
	import PageHead from '$lib/layout/PageHead.svelte';
	import TypicalPage from '$lib/layout/TypicalPage.svelte';
	import TitleLink from '$lib/navigation/TitleLink.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime';
	import Card from '$lib/ui/Card.svelte';
	import type { Snapshot } from './$types';

	let { data } = $props();

	let term = $state('');
	const results = $derived(
		term.trim() ? searchHelp(data.articles, term, data.emptyWords) : undefined
	);

	// Back from one that was found, to the others
	export const snapshot: Snapshot<string> = {
		capture: () => term,
		restore: (searched) => {
			term = searched;
		}
	};

	function openFirst() {
		const first = results?.[0];
		if (first) goto(resolve(localizeHref(hrefOf(first)) as '/'));
	}
</script>

<PageHead title={`${m.help()} | Fuiz`} canonicalPath="/help" />

<TypicalPage>
	{#snippet bar()}
		<h1>{m.help()}<TitleLink href={resolve(localizeHref('/'))} /></h1>
		<div class="search"><HelpSearch bind:term onenter={openFirst} /></div>
	{/snippet}
	{#if results}
		<div class="results">
			<Card padding="0.5em"><HelpResults {results} {term} /></Card>
		</div>
	{:else}
		<div class="groups">
			{#each topics as group (group.name)}
				<section>
					<h2>{data.groups[group.name]}</h2>
					<Card padding="0.5em"><TopicList topics={group.topics} titles={data.titles} /></Card>
				</section>
			{/each}
		</div>
	{/if}
	{#each data.notHere as block, index (index)}
		{#if block.kind === 'text'}<p><Pieces pieces={block.pieces} /></p>{/if}
	{/each}
</TypicalPage>

<style>
	.search {
		flex: 1 1 10em;
		max-width: 24em;
		margin-inline-start: auto;
	}

	.results {
		padding-top: 0.6em;
	}

	@media (width <= 43.75rem) {
		.search {
			flex-basis: 100%;
			max-width: none;
		}
	}

	.groups {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(24em, 100%), 1fr));
		align-items: start;
		gap: 1.6em 1.4em;
		padding: 0.6em 0 0;
	}

	p {
		margin: 1.8em 0 2em;
	}

	h2 {
		margin: 0 0 0.5em;
		font-family: var(--alternative-font);
		font-size: 1.25em;
		line-height: 1.2;
	}
</style>
