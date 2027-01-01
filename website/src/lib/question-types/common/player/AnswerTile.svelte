<script lang="ts">
	import type { ShownAnswer } from '$lib/answers';
	import SmallPicture from '$lib/media/SmallPicture.svelte';
	import { getLook } from '$lib/presentation.svelte';
	import { symbolFor } from '$lib/symbols';
	import Formatted from '$lib/text/Formatted.svelte';
	import { paletteClass } from '$lib/ui/palette';

	/** One of the choices in small, in the colour and with the symbol it has on every screen. */
	let {
		index,
		answer,
		mine = false
	}: {
		index: number;
		/** Absent in a game that keeps the answers off phones. */
		answer: ShownAnswer | undefined;
		/** Whether it is the player's pick, which is followed from the button that was pressed. */
		mine?: boolean;
	} = $props();

	const look = getLook();
	let symbol = $derived(symbolFor(look.symbols, index));
</script>

<span class={['tile', paletteClass(index)]} data-keep={mine ? `answer-${index}` : undefined}>
	<symbol.icon title={answer ? undefined : symbol.label()} aria-hidden={answer ? 'true' : undefined} height="1.2em" width="1.2em" />
	{#if answer?.media}
		<span class="text"><SmallPicture media={answer.media} /></span>
	{:else if answer?.text}
		<span class="text" dir="auto"><Formatted text={answer.text} /></span>
	{/if}
</span>

<style>
	.tile {
		display: inline-flex;
		align-items: center;
		gap: 0.4em;
		max-width: 100%;
		box-sizing: border-box;
		margin: 0.15em 0 0.2em;
		padding: 0.3em 0.6em 0.3em 0.45em;
		border: 0.1em solid transparent;
		border-radius: 0.5em;
		background: var(--btn-bg);
		box-shadow: 0 0.2em 0 var(--btn-deep);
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

	/* On the colour a right answer floods the screen with, its own would clash or be lost: it
	   turns white with the sign above it, and only the symbol keeps the colour. */
	:global(.celebrate) .tile {
		--edge: color-mix(in srgb, var(--correct) 62%, black);
		background: #fff;
		box-shadow: 0 0.2em 0 var(--edge);
		color: var(--palette-dark);
		animation: on-colour 240ms 60ms backwards;
	}

	:global(.celebrate) .tile > :global(svg) {
		color: var(--btn-bg);
		animation: symbol-on-colour 240ms 60ms backwards;
	}

	@keyframes on-colour {
		from {
			background: var(--btn-bg);
			box-shadow: 0 0.2em 0 var(--btn-deep);
			color: var(--btn-fg, #fff);
		}
	}

	@keyframes symbol-on-colour {
		from {
			color: var(--btn-fg, #fff);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		:global(.celebrate) .tile,
		:global(.celebrate) .tile > :global(svg) {
			animation: none;
		}
	}

	/* A box like this doesn't take over the line through a wrong answer. */
	:global(.struck) .text {
		text-decoration: line-through;
		text-decoration-thickness: 0.08em;
	}
</style>
