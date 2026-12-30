<script lang="ts">
	import type { Component, Snippet } from 'svelte';
	import MoreVert from '~icons/ui/dots-vertical';
	import MenuItem from './MenuItem.svelte';

	export type OverflowItem = {
		label: string;
		icon?: Component;
		/** A few words more, under it */
		hint?: string;
		/** Destructive items sort last and sit below a rule, in the error colour. */
		danger?: boolean;
		onclick: () => void;
	};

	let {
		id,
		label,
		items,
		trigger
	}: {
		id: string;
		label: string;
		items: OverflowItem[];
		/** What opens it, in place of three dots. It needs `popovertarget` set to the menu's id. */
		trigger?: Snippet;
	} = $props();

	let popoverEl = $state<HTMLDivElement>();

	/** Filled when first opened: a page of quizzes has one of these on each. */
	let used = $state(false);

	let ordered = $derived([...items.filter((i) => !i.danger), ...items.filter((i) => i.danger)]);
	let firstDanger = $derived(ordered.findIndex((i) => i.danger));
</script>

{#if trigger}
<div style:anchor-name="--{id}">{@render trigger()}</div>
{:else}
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
{/if}

<div
	bind:this={popoverEl}
	{id}
	popover="auto"
	class="floating dropdown"
	style:position-anchor="--{id}"
	onbeforetoggle={() => {
		used = true;
	}}
>
	{#each used ? ordered : [] as item, index (item.label)}
		{#if index === firstDanger && index > 0}
			<hr />
		{/if}
		<MenuItem
			label={item.label}
			icon={item.icon}
			hint={item.hint}
			danger={item.danger}
			onclick={() => {
				popoverEl?.hidePopover();
				item.onclick();
			}}
		/>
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
		padding: 0.35em;
		font-size: 1.05rem;
		min-width: 11em;
	}

	/* Only what shows it is said here: the rest holds while it closes too */
	.dropdown:popover-open {
		display: flex;
	}

	.dropdown:dir(rtl) {
		position-area: bottom span-right;
	}

	hr {
		border: none;
		border-top: 1px solid var(--outline);
		margin: 0.35em 0.3em;
	}
</style>
