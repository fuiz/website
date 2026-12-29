<script lang="ts">
	import type { Snippet } from 'svelte';
	import { isWebsite, resolveIfInternal } from './resolveIfInternal';

	let {
		href,
		plain = false,
		newTab = isWebsite(href),
		children
	}: {
		href: string;
		/** Without the underline, for navigation rather than a link in running text */
		plain?: boolean;
		/** Other websites open in a tab of their own unless told otherwise */
		newTab?: boolean;
		children?: Snippet;
	} = $props();
</script>

<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
<a href={resolveIfInternal(href)} target={newTab ? '_blank' : undefined} class={{ plain }}>
	{@render children?.()}
</a>

<style>
	a {
		color: inherit;
		border-radius: 0.15em;
		font-weight: 600;
		text-decoration: underline;
		text-decoration-color: color-mix(in srgb, currentColor 45%, transparent);
		text-decoration-thickness: 0.08em;
		text-underline-offset: 0.2em;
		overflow-wrap: anywhere;
	}

	a:hover {
		text-decoration-color: currentColor;
	}

	a:focus-visible {
		outline: 2px solid var(--on-surface);
		outline-offset: 0.1em;
	}

	a.plain {
		display: inline-flex;
		align-items: center;
		padding: 0.2em;
		font-weight: 400;
		color: var(--on-surface-variant);
		text-decoration: none;
	}

	a.plain:hover {
		text-decoration: underline;
	}
</style>
