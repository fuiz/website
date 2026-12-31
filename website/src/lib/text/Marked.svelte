<script lang="ts">
	import type { Snippet } from 'svelte';
	import Formatted from './Formatted.svelte';
	import { mayHaveMarks, piecesOf } from './markup';

	/**
	 * A field for a text that can have marks. They are only there to see while it is being
	 * written: otherwise it looks like it will in the game.
	 */
	let {
		text,
		padding,
		isTop = false,
		children
	}: {
		text: string;
		/** The field's own, with its border */
		padding: string;
		/** Whether it is written from the top, with room left under it */
		isTop?: boolean;
		/** The textarea */
		children: Snippet;
	} = $props();

	let pieces = $derived(mayHaveMarks(text) ? piecesOf(text) : []);
	let hasMarks = $derived(pieces.some(({ kind }) => kind !== 'text'));
</script>

<div class={['marked', { formatted: hasMarks }]}>
	{@render children()}
	{#if hasMarks}
		<div class={['shown', { top: isTop }]} style:padding aria-hidden="true" dir="auto"><Formatted {text} {pieces} /></div>
	{/if}
</div>

<style>
	/* Both in one place, which is as tall as the taller, so nothing moves as one takes over. */
	.marked {
		display: grid;
		width: 100%;
		min-width: 0;
	}

	.marked > :global(*) {
		grid-area: 1 / 1;
		min-width: 0;
	}

	.formatted > :global(textarea:not(:focus)) {
		color: transparent;
	}

	.shown {
		box-sizing: border-box;
		pointer-events: none;
		align-self: center;
		font-weight: var(--field-weight, inherit);
		text-align: inherit;
		overflow-wrap: anywhere;
		white-space: pre-wrap;
	}

	.top {
		align-self: start;
	}

	.formatted:focus-within > .shown {
		visibility: hidden;
	}
</style>
