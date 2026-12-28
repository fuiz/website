<script lang="ts">
	import { page } from '$app/state';
	import ErrorPage from '$lib/feedback/ErrorPage.svelte';
	import PageHead from '$lib/layout/PageHead.svelte';
	import * as m from '$lib/paraglide/messages.js';

	// The error's own message is written for developers, so only its number is shown.
	let title = $derived(page.status === 404 ? m.page_not_found() : m.something_went_wrong());
</script>

<PageHead title="{title} | Fuiz" />

<ErrorPage {title} detail={m.error_code({ code: page.status })} />
