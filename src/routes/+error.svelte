<script lang="ts">
	import { online } from 'svelte/reactivity/window';
	import { page } from '$app/state';
	import ErrorPage from '$lib/feedback/ErrorPage.svelte';
	import PageHead from '$lib/layout/PageHead.svelte';
	import * as m from '$lib/paraglide/messages.js';

	// The error's own message is written for developers, so only its number is shown.
	let missing = $derived(page.status === 404);
	let offline = $derived(!missing && online.current === false);
	let title = $derived(
		missing ? m.page_not_found() : offline ? m.offline() : m.something_went_wrong()
	);
</script>

<PageHead title="{title} | Fuiz" />

<ErrorPage
	{title}
	detail={offline ? m.offline_detail() : m.error_code({ code: page.status })}
	retry={!missing}
/>
