<script lang="ts">
	import type { Snippet } from 'svelte';
	import { getLook } from '$lib/presentation.svelte';
	import { symbolFor } from '$lib/symbols';
	import Formatted from '$lib/text/Formatted.svelte';
	import FitText, { type FitMetrics } from '$lib/ui/FitText.svelte';

	let {
		index,
		text,
		fit,
		checkbox = undefined
	}: {
		index: number;
		text: string;
		/** Of all the answers, so that they share one size */
		fit: FitMetrics;
		/** Shown in the corner, for when several can be picked */
		checkbox?: Snippet;
	} = $props();

	const look = getLook();
	let symbol = $derived(symbolFor(look.symbols, index));
	let wordiness = $derived(Math.max(1, fit.length / 25));
</script>

<!--
	What an answer to tap shows: its symbol above its text, or beside it where the button is too
	low for both. It fills the button, which can be no lower than the hidden copy of the text.
-->
<span
	class={['face', { checkable: checkbox, long: fit.length > 50 }]}
	style:--wordiness={wordiness}
	data-spoken
>
	<span class="ghost" aria-hidden="true"><Formatted {text} /></span>
	<span class="space">
		<span class="layout">
			{#if checkbox}
				<span class="checkbox">{@render checkbox()}</span>
			{/if}
			<span class="icon">
				<symbol.icon title={symbol.label()} height="1em" width="1em" />
			</span>
			<span class="text" dir="auto">
				<FitText {text} metrics={fit} contained={false} />
			</span>
		</span>
	</span>
</span>

<style>
	.face {
		--symbol: 2.4em;
		/* The width the symbol and the checkbox take beside the text */
		--side: 2.9em;
		position: relative;
		display: flex;
		width: 100%;
		height: 100%;
	}

	/* Set small, and in need of the width that both of them take. */
	.long.checkable {
		--symbol: 1.9em;
		--side: 2.4em;
	}

	/* As tall as the text is at its smallest, beside the symbol. */
	.ghost {
		visibility: hidden;
		box-sizing: border-box;
		width: 100%;
		margin: auto;
		padding-inline: calc(var(--side) / 0.6);
		font-size: var(--fit-min, 0.75em);
		line-height: 1.2;
		overflow-wrap: anywhere;
	}

	.space {
		position: absolute;
		inset: 0;
		container: face / size;
		/* What the height below is counted in; the layout sets it back. */
		font-size: calc(1em * var(--wordiness));
	}

	/* As much room is left on the far side of the text, so it stays in the middle. */
	.layout {
		--icon: min(var(--symbol), 80cqh);
		--fit-width: calc(100cqw - 2 * var(--side) - 0.4em);
		--fit-height: 100cqh;
		width: 100%;
		height: 100%;
		display: grid;
		grid-template-columns: var(--side) minmax(0, 1fr) var(--side);
		align-items: center;
		font-size: calc(1em / var(--wordiness));
	}

	/* Several lines look centred anyway, and need the width. */
	.long:where(:not(.checkable)) .layout {
		--fit-width: calc(100cqw - var(--side) - 0.4em);
		grid-template-columns: var(--side) minmax(0, 1fr) 0.4em;
	}

	.icon {
		display: flex;
		justify-content: center;
	}

	.icon > :global(svg) {
		width: var(--icon);
		height: var(--icon);
	}

	.text {
		min-width: 0;
		text-wrap: balance;
	}

	.checkbox {
		display: flex;
		justify-content: center;
	}

	/* The checkbox comes first, and the symbol takes the far side. */
	.checkable .icon {
		order: 1;
	}

	/* Room for the symbol to have a line of its own: more of it, the more there is to read.
	   A narrow button has no width to spare beside it. */
	@container face (height >= 5em) or (aspect-ratio < 0.8) {
		.face .layout {
			--icon: clamp(2em, min(43cqh, 45cqw), 5em);
			--gap: 0.3em;
			--fit-width: calc(100cqw - 0.8em);
			--fit-height: calc(100cqh - var(--icon) - var(--gap) - 0.2em);
			display: flex;
			flex-direction: column;
			justify-content: center;
			gap: var(--gap);
		}

		.face .icon {
			order: 0;
		}

		.text {
			width: 100%;
		}

		.checkbox {
			position: absolute;
			top: 0.3em;
			inset-inline-start: 0.3em;
		}
	}
</style>
