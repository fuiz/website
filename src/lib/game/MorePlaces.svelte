<script lang="ts">
	import { formatNumber } from '$lib/numbers';
	import * as m from '$lib/paraglide/messages.js';
	import ExpandLess from '~icons/material-symbols/expand-less';
	import ExpandMore from '~icons/material-symbols/expand-more';

	/** "And 5 more", which brings the rest of the places onto the page. */
	let { count, open = $bindable() }: { count: number; open: boolean } = $props();
</script>

<!-- Each state has its own button, at the end of its list, so opening the list moves
     the focus along. -->
<button
	type="button"
	{@attach (button) => {
		if (open) button.focus({ preventScroll: true });
	}}
	aria-expanded={open} onclick={() => (open = !open)}>
	{#if open}
		{m.close()}
		<ExpandLess height="1.2em" width="1.2em" aria-hidden="true" />
	{:else}
		{m.and_more_players({ count, shown: formatNumber(count) })}
		<ExpandMore height="1.2em" width="1.2em" aria-hidden="true" />
	{/if}
</button>

<style>
	button {
		appearance: none;
		display: inline-flex;
		align-items: center;
		gap: 0.2em;
		padding-block: 0.45em;
		padding-inline: 0.8em 0.5em;
		border: 1px solid var(--outline);
		border-bottom-width: calc(1px + 0.15em);
		border-radius: 0.6em;
		background: var(--surface);
		color: inherit;
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}

	button:hover {
		background-image: linear-gradient(var(--hover), var(--hover));
	}

	button:focus-visible {
		outline: 3px solid var(--on-surface);
		outline-offset: 2px;
	}
</style>
