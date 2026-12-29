<script lang="ts">
	import PageHead from '$lib/layout/PageHead.svelte';
	import TypicalPage from '$lib/layout/TypicalPage.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import type { PageData, Snapshot } from './$types';
	import Listing from './Listing.svelte';

	let {
		data
	}: {
		data: PageData;
	} = $props();

	let listing = $state<ReturnType<typeof Listing>>();

	export const snapshot: Snapshot<ReturnType<ReturnType<typeof Listing>['capture']> | undefined> = {
		capture: () => listing?.capture(),
		restore: (saved) => {
			if (saved) listing?.restore(saved);
		}
	};
</script>

<PageHead title={`${m.library()} | Fuiz`} canonicalPath="/library" />

<TypicalPage>
	<Listing
		bind:this={listing}
		query={data.query}
		availableLanguages={data.availableLanguages}
		rows={data.rows}
		results={data.results}
		total={data.total}
		failed={data.failed}
	/>
</TypicalPage>
