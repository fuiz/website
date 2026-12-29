<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import ErrorPage from '$lib/feedback/ErrorPage.svelte';
	import PageHead from '$lib/layout/PageHead.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime';

	let missing = $derived(page.status === 404);
	let title = $derived(missing ? m.library_quiz_missing() : m.something_went_wrong());
</script>

<PageHead title="{title} | Fuiz" />

<ErrorPage
	{title}
	detail={missing ? undefined : m.error_code({ code: page.status })}
	action={missing
		? { label: m.browse_library(), href: resolve(localizeHref('/library')) }
		: { label: m.retry(), href: page.url.pathname + page.url.search }}
/>
