<script lang="ts">
	import type { Snippet } from 'svelte';
	import ExpandMore from '~icons/material-symbols/expand-more';

	let {
		value,
		leading,
		onclick,
		popovertarget,
		anchorName,
		disabled = false,
		ariaLabel
	}: {
		value: string;
		leading?: Snippet;
		onclick?: () => void;
		popovertarget?: string;
		anchorName?: string;
		disabled?: boolean;
		ariaLabel?: string;
	} = $props();
</script>

<button
	type="button"
	class="trigger"
	style:anchor-name={anchorName ? `--${anchorName}` : undefined}
	{disabled}
	{onclick}
	{popovertarget}
	aria-label={ariaLabel}
	aria-haspopup="listbox"
>
	{#if leading}
		<span class="leading">{@render leading()}</span>
	{/if}
	<span class="value">{value}</span>
	<span class="chev"><ExpandMore height="1.1em" width="1.1em" /></span>
</button>

<style>
	.trigger {
		appearance: none;
		display: inline-flex;
		align-items: center;
		gap: 0.5em;
		font: inherit;
		color: inherit;
		background: none;
		border: 1px solid var(--outline);
		border-radius: 0.7em;
		padding-block: 0.35em;
		padding-inline: 0.8em 0.5em;
		cursor: pointer;
		transition:
			border-color 100ms cubic-bezier(0.2, 0, 0, 1),
			background 100ms cubic-bezier(0.2, 0, 0, 1);
	}

	.trigger:hover:not(:disabled) {
		background: var(--hover);
	}

	.trigger:disabled {
		opacity: 0.5;
		cursor: default;
	}

	.leading {
		display: inline-flex;
		align-items: center;
		color: var(--on-surface-variant);
	}

	.value {
		text-transform: capitalize;
	}

	.chev {
		display: flex;
		margin-inline-start: auto;
	}
</style>
