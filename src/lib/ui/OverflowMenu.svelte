<script lang="ts">
	import type { Component } from 'svelte';
	import MoreVert from '~icons/material-symbols/more-vert';

	export type OverflowItem = {
		label: string;
		icon?: Component;
		/** Destructive items sort last and sit below a rule, in the error colour. */
		danger?: boolean;
		onclick: () => void;
	};

	let {
		id,
		label,
		items
	}: {
		id: string;
		label: string;
		items: OverflowItem[];
	} = $props();

	let popoverEl = $state<HTMLDivElement>();

	/** Filled when first opened: a page of quizzes has one of these on each. */
	let used = $state(false);

	let ordered = $derived([...items.filter((i) => !i.danger), ...items.filter((i) => i.danger)]);
	let firstDanger = $derived(ordered.findIndex((i) => i.danger));
</script>

<button
	class="trigger"
	type="button"
	popovertarget={id}
	style:anchor-name="--{id}"
	title={label}
	aria-label={label}
>
	<MoreVert height="1.1em" width="1.1em" />
</button>

<div
	bind:this={popoverEl}
	{id}
	popover="auto"
	class="dropdown"
	style:position-anchor="--{id}"
	onbeforetoggle={() => {
		used = true;
	}}
>
	{#each used ? ordered : [] as item, index (item.label)}
		{#if index === firstDanger && index > 0}
			<hr />
		{/if}
		<button
			type="button"
			class="item"
			class:danger={item.danger}
			onclick={() => {
				popoverEl?.hidePopover();
				item.onclick();
			}}
		>
			{#if item.icon}
				<item.icon class="icon" height="1.5em" width="1.5em" />
			{/if}
			<span>{item.label}</span>
		</button>
	{/each}
</div>

<style>
	.trigger {
		appearance: none;
		font: inherit;
		color: inherit;
		background: none;
		border: none;
		border-radius: 0.4em;
		padding: 0.25em;
		display: flex;
		align-items: center;
		cursor: pointer;
		opacity: 0.7;
		transition:
			opacity var(--quick) var(--ease-out),
			background-color var(--quick) var(--ease-out);
	}

	.trigger:where(:hover, :focus-visible) {
		opacity: 1;
		background: var(--hover);
	}

	/*
	 * Material 3 menu sizing (16px labels, 48px items, 12px insets, 24px icons), in em of
	 * the menu's own 16px so it scales with the page; the corners stay rounded like Fuiz's
	 * cards, with inset rounded items.
	 */
	.dropdown {
		flex-direction: column;
		gap: 0.125em;
		position: fixed;
		position-area: bottom span-left;
		/* On a narrow phone neither side of the button has room for it. */
		position-try-fallbacks:
			flip-block, flip-inline, flip-block flip-inline, bottom span-all, top span-all;
		inset: unset;
		margin: 0.3em 0;
		padding: 0.5em;
		/* a step above the cards it opens over */
		background: var(--surface-container-high);
		/* Only visible in forced-colors mode, where the fill is dropped. */
		border: 1px solid transparent;
		border-radius: 0.75em;
		color: inherit;
		font-size: 0.8em;
		min-width: 11em;
		box-shadow:
			0 1px 3px color-mix(in srgb, var(--shadow-color) 12%, transparent),
			0 8px 24px color-mix(in srgb, var(--shadow-color) 24%, transparent);
	}

	/* Only what shows it is said here: the rest holds while it closes too */
	.dropdown:popover-open {
		display: flex;
	}

	.dropdown:dir(rtl) {
		position-area: bottom span-right;
	}

	.item {
		appearance: none;
		font: inherit;
		color: inherit;
		background: none;
		border: none;
		border-radius: 0.5em;
		box-sizing: border-box;
		min-height: 3em;
		padding: 0 0.75em;
		display: flex;
		align-items: center;
		gap: 0.75em;
		text-align: start;
		cursor: pointer;
		white-space: nowrap;
	}

	.item:where(:hover, :focus-visible) {
		background: var(--hover);
	}

	.item :global(.icon) {
		flex-shrink: 0;
		opacity: 0.8;
	}

	.item.danger {
		color: var(--danger);
	}

	.item.danger :global(.icon) {
		opacity: 1;
	}

	hr {
		border: none;
		border-top: 1px solid var(--outline);
		margin: 0.375em 0.25em;
	}
</style>
