<script lang="ts">
	import { page } from '$app/state';
	import ErrorPage from '$lib/feedback/ErrorPage.svelte';
	import PageHead from '$lib/layout/PageHead.svelte';
	import * as m from '$lib/paraglide/messages.js';

	// A share link is only good for a while, so one that finds nothing has most likely run out.
	let expired = $derived(page.status === 404);
	let title = $derived(expired ? m.share_link_expired() : m.something_went_wrong());
</script>

<PageHead title="{title} | Fuiz" />

<ErrorPage
	{title}
	detail={expired
		? m.share_link_expired_detail({ days: 30 })
		: m.error_code({ code: page.status })}
	retry={!expired}
/>
