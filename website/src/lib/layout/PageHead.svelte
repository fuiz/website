<script lang="ts">
	import { env } from '$env/dynamic/public';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime';

	/**
	 * Title, description and (optionally) canonical link for pages that don't
	 * need custom copy. Falls back to the site-wide title and description.
	 */
	let {
		title = m.main_title(),
		description = m.main_desc(),
		canonicalPath
	}: { title?: string; description?: string; canonicalPath?: string } = $props();
</script>

<svelte:head>
	<title>{title}</title>
	<meta property="og:title" content={title} />
	<meta name="description" content={description} />
	<meta property="og:description" content={description} />
	{#if canonicalPath !== undefined}
		<link rel="canonical" href={env.PUBLIC_PLAY_URL + localizeHref(canonicalPath)} />
	{/if}
</svelte:head>
