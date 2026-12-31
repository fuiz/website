<script lang="ts">
	import type { Snippet } from 'svelte';
	import ExpandMore from '~icons/ui/chevron-down';
	import SectionLabel from './SectionLabel.svelte';

	/** The box that shows what is chosen, and opens the choices (SelectMenu) when pressed. */
	let {
		value,
		caption,
		leading,
		active = false,
		capitalize = false,
		popovertarget,
		ariaLabel,
		onclick
	}: {
		value: string;
		/** What it chooses, shown above it */
		caption?: string;
		leading?: Snippet;
		/** Stands out, for a filter that is on */
		active?: boolean;
		/** For names of languages, which many languages write without a capital */
		capitalize?: boolean;
		/** The id of its menu */
		popovertarget?: string;
		ariaLabel?: string;
		/** For one whose choices take a dialog of their own */
		onclick?: () => void;
	} = $props();
</script>

<button
	type="button"
	class="trigger"
	style:anchor-name={popovertarget ? `--${popovertarget}` : undefined}
	{popovertarget}
	{onclick}
	aria-haspopup={popovertarget ? undefined : 'dialog'}
	aria-label={ariaLabel}
>
	{#if caption}
		<SectionLabel as="span">{caption}</SectionLabel>
	{/if}
	<span class={['box text-box', { active }]}>
		{#if leading}
			<span class="leading">{@render leading()}</span>
		{/if}
		<span class={['value', { capitalize }]}>{value}</span>
		<span class="chev"><ExpandMore height="1.1em" width="1.1em" /></span>
	</span>
</button>

<style>
	.trigger {
		appearance: none;
		display: inline-flex;
		flex-direction: column;
		gap: 0.2em;
		box-sizing: border-box;
		min-width: 0;
		padding: 0;
		border: none;
		background: none;
		font: inherit;
		color: inherit;
		text-align: start;
		cursor: pointer;
	}

	.trigger:focus-visible {
		outline: none;
	}

	.trigger:focus-visible .box {
		outline: 3px solid var(--on-surface);
		outline-offset: 2px;
	}

	.box {
		display: flex;
		align-items: center;
		gap: 0.35em;
		padding-block: 0.35em;
		padding-inline: 0.6em 0.4em;
	}

	.box.active {
		border-color: var(--on-surface);
	}

	.leading,
	.chev {
		display: flex;
		flex: none;
	}

	.leading {
		color: var(--on-surface-variant);
	}

	.value {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: var(--select-wrap, normal);
		overflow-wrap: break-word;
		line-height: 1.26;
	}

	.capitalize {
		text-transform: capitalize;
	}

	.chev {
		margin-inline-start: auto;
	}
</style>
