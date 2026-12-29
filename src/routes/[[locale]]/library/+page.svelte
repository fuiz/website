<script lang="ts">
	import { page } from '$app/state';
	import PageHead from '$lib/layout/PageHead.svelte';
	import TypicalPage from '$lib/layout/TypicalPage.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import type { PageData, Snapshot } from './$types';
	import Listing from './Listing.svelte';
	import { lastSearch } from './lastSearch';

	let {
		data
	}: {
		data: PageData;
	} = $props();

	$effect(() => {
		lastSearch.value = page.url.search;
	});

	let listing = $state<ReturnType<typeof Listing>>();

	export const snapshot: Snapshot<ReturnType<ReturnType<typeof Listing>['capture']> | undefined> = {
		capture: () => listing?.capture(),
		restore: (saved) => {
			if (saved) listing?.restore(saved);
		}
	};
</script>

<PageHead title={`${m.library()} | Fuiz`} description={m.library_lede()} canonicalPath="/library" />

<TypicalPage>
	<Listing
		bind:this={listing}
		query={data.query}
		availableLanguages={data.availableLanguages}
		rows={data.rows}
		results={data.results}
		total={data.total}
		close={data.close}
		failed={data.failed}
	/>
</TypicalPage>
