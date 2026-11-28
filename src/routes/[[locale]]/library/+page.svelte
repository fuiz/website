<script lang="ts">
	import PageHead from '$lib/layout/PageHead.svelte';
	import TypicalPage from '$lib/layout/TypicalPage.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import type { PageServerData } from './$types';
	import Listing from './Listing.svelte';

	let {
		data
	}: {
		data: PageServerData;
	} = $props();
</script>

<PageHead title={`${m.library()} | Fuiz`} canonicalPath="/library" />

<TypicalPage>
	<Listing
		query={data.query}
		availableLanguages={data.availableLanguages}
		rows={data.rows}
		results={data.results}
		total={data.total}
	/>
</TypicalPage>
