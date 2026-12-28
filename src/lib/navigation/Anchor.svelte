<script lang="ts">
	import type { Snippet } from 'svelte';
	import { resolveIfInternal } from './resolveIfInternal';

	let {
		href,
		plain = false,
		children
	}: {
		href: string;
		/** Without the highlight, for navigation rather than a link in running text */
		plain?: boolean;
		children?: Snippet;
	} = $props();
</script>

<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
<a href={resolveIfInternal(href)} target="_blank" class:plain>
	{@render children?.()}
</a>

<style>
	a {
		text-decoration: none;
		--highlight: color-mix(in srgb, currentColor 20%, transparent);
		background: var(--highlight);
		color: inherit;
		padding: 0.05em 0.15em;
		border-radius: 0.15em;
		font-weight: bold;

		display: inline-flex;
		align-items: center;
	}

	a:focus,
	a:hover {
		outline: 0.15em solid var(--highlight);
		text-decoration: underline solid;
	}

	a.plain {
		background: none;
		padding: 0.2em;
		font-weight: 400;
		color: var(--on-surface-variant);
	}

	a.plain:focus-visible {
		outline: 2px solid var(--on-surface);
	}

	a.plain:hover:not(:focus-visible) {
		outline: none;
	}
</style>
