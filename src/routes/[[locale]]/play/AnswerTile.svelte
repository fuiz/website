<script lang="ts">
	import { paletteClass } from '$lib/palette';
	import { getLook } from '$lib/presentation.svelte';
	import { symbolFor } from '$lib/symbols';

	/** One of the choices in small, in the colour and with the symbol it has on every screen. */
	let {
		index,
		text,
		mine = false
	}: {
		index: number;
		/** Absent in a game that keeps the answers off phones. */
		text: string | undefined;
		/** Whether it is the player's pick, which is followed from the button that was pressed. */
		mine?: boolean;
	} = $props();

	const look = getLook();
	let symbol = $derived(symbolFor(look.symbols, index));
</script>

<span class={['tile', paletteClass(index)]} data-keep={mine ? `answer-${index}` : undefined}>
	<symbol.icon title={text ? undefined : symbol.label()} aria-hidden={text ? 'true' : undefined} height="1.2em" width="1.2em" />
	{#if text}<span class="text" dir="auto">{text}</span>{/if}
</span>

<style>
	.tile {
		display: inline-flex;
		align-items: center;
		gap: 0.4em;
		max-width: 100%;
		box-sizing: border-box;
		margin: 0.2em 0 0.15em;
		padding: 0.3em 0.6em 0.3em 0.45em;
		border: 0.1em solid var(--btn-deep);
		border-radius: 0.5em;
		background: var(--btn-bg);
		box-shadow: 0 0.15em 0 var(--btn-deep);
		color: var(--btn-fg, #fff);
		font-weight: 600;
		text-align: start;
	}

	.tile:dir(rtl) {
		padding-inline: 0.45em 0.6em;
	}

	.tile:not(:has(.text)) {
		padding: 0.35em 0.6em;
	}

	.tile > :global(svg) {
		flex: none;
	}

	.text {
		min-width: 0;
		overflow-wrap: anywhere;
	}

	/* A box like this doesn't take over the line through a wrong answer. */
	:global(.struck) .text {
		text-decoration: line-through;
		text-decoration-thickness: 0.08em;
	}
</style>
