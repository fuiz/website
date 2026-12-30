<script lang="ts">
	import type { Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import { localizeHref } from '$lib/paraglide/runtime';

	/** To another page of this site, from the help or into it. */
	let { to, children }: { to: `/${string}`; children: Snippet } = $props();
</script>

<a href={resolve(localizeHref(to) as '/')}>{@render children()}</a>

<style>
	a {
		color: inherit;
		font-weight: 600;
		text-underline-offset: 0.2em;
	}
</style>
