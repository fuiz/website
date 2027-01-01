<script lang="ts">
	import { formatNumber } from '$lib/language/numbers';
	import * as m from '$lib/paraglide/messages.js';
	import { getTextDirection } from '$lib/paraglide/runtime';
	import { getLook } from '$lib/presentation.svelte';
	import { symbolFor } from '$lib/symbols';
	import Formatted from '$lib/text/Formatted.svelte';
	import { paletteClass } from '$lib/ui/palette';
	import { type PlacedItem, toMove } from './replyParts';

	/**
	 * A wrong order set against the right one: where the player had each item, joined to where it
	 * belongs. What was in its place has a level line.
	 */
	let {
		items,
		symbols
	}: {
		items: PlacedItem[];
		/** The colour and symbol each item had while it was being sorted, if that is known. */
		symbols?: number[] | null;
	} = $props();

	const look = getLook();

	let joined = $derived(
		items.map((item, index) => ({ ...item, index, symbol: symbols?.[index] ?? index }))
	);
	/** What has to move stands out from what was only pushed along by it. */
	let moves = $derived(toMove(items));
	let asGiven = $derived(joined.toSorted((a, b) => a.given - b.given));

	/** How high each row is, as a long item takes more lines. */
	const heights = $state<number[]>([]);
	let height = $derived(heights.reduce((sum, row) => sum + row, 0));
	const middle = (row: number) =>
		heights.slice(0, row).reduce((sum, one) => sum + one, 0) + (heights[row] ?? 0) / 2;

	/** From the middle of one row to the middle of another, level at both ends. */
	const line = (from: number, to: number) =>
		`M0 ${middle(from)}C50 ${middle(from)} 50 ${middle(to)} 100 ${middle(to)}`;
</script>

<div class="review" dir={getTextDirection()} data-spoken>
	<span class="tag" data-appear>{m.your_answer()}</span>
	<span class="tag right" data-appear>{m.correct_answer()}</span>
	<div class="given" aria-hidden="true">
		{#each asGiven as { symbol, given } (given)}
			{const { icon: Icon } = $derived(symbolFor(look.symbols, symbol))}
			<div class="place" style:height="{heights[given]}px">
				<span class={['tile', paletteClass(symbol)]} data-keep="answer-{symbol}">
					<Icon height="1.2em" width="1.2em" />
				</span>
			</div>
		{/each}
	</div>
	<svg
		class="lines"
		viewBox="0 0 100 {height || 1}"
		preserveAspectRatio="none"
		style:height="{height}px"
		aria-hidden="true"
	>
		{#each joined.toSorted((a, b) => Number(moves.has(a.index)) - Number(moves.has(b.index))) as { symbol, given, index } (index)}
			<g class={[paletteClass(symbol), { moves: moves.has(index) }]} style:--row={given}>
				<!-- Its edge, which shows what goes over what where they cross -->
				<path class="edge" d={line(given, index)} pathLength="1" />
				<path d={line(given, index)} pathLength="1" />
			</g>
		{/each}
	</svg>
	<ol role="list" class="right">
		{#each joined as { text, symbol, given, index } (index)}
			{const { icon: Icon } = $derived(symbolFor(look.symbols, symbol))}
			<li bind:offsetHeight={heights[index]}>
				<span class={['tile', paletteClass(symbol)]} data-appear>
					<Icon height="1.2em" width="1.2em" aria-hidden="true" />
					<span class="text" dir="auto"><Formatted {text} /></span>
				</span>
				<span class="sr-only">{m.your_answer()}: {formatNumber(given + 1)}</span>
			</li>
		{/each}
	</ol>
</div>

<style>
	.review {
		display: grid;
		grid-template-columns: auto minmax(3em, 1fr) minmax(0, 3.2fr);
	}

	.tag {
		grid-column: span 2;
		padding-block-end: 0.2em;
		font-size: 0.75em;
		line-height: 1.2;
		color: var(--on-surface-variant);
	}

	.right {
		grid-column: 3;
	}

	ol {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		position: relative;
		padding-block: 0.2em 0.35em;
	}

	.place {
		box-sizing: border-box;
		display: flex;
		align-items: center;
		padding-block: 0.2em 0.35em;
	}

	.tile {
		display: flex;
		align-items: center;
		gap: 0.4em;
		min-height: 2.2em;
		box-sizing: border-box;
		padding: 0.25em 0.5em;
		border: 0.1em solid transparent;
		border-radius: 0.5em;
		background: var(--btn-bg);
		box-shadow: 0 0.15em 0 var(--btn-deep);
		color: var(--btn-fg, #fff);
		font-weight: 600;
		line-height: 1.2;
	}

	.tile > :global(svg) {
		flex: none;
	}

	.text {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.lines {
		display: block;
		width: 100%;
		/* On into the tiles, which the ends of the lines are under */
		overflow: visible;
	}

	/* Runs the way the page does. */
	.lines:dir(rtl) {
		scale: -1 1;
	}

	path {
		fill: none;
		/* The tile's own colour, lighter where that would be lost on a dark page */
		stroke: color-mix(in oklab, var(--btn-bg), var(--btn-ink));
		stroke-width: 0.12em;
		vector-effect: non-scaling-stroke;
	}

	.moves path {
		stroke-width: 0.4em;
	}

	path.edge {
		stroke: var(--surface-raised);
		stroke-width: 0.4em;
	}

	.moves path.edge {
		stroke-width: 0.75em;
	}

	@media (prefers-reduced-motion: no-preference) {
		path {
			stroke-dasharray: 1;
			animation: join 500ms calc(300ms + var(--row) * 70ms) var(--ease-out) backwards;
		}
	}

	@keyframes join {
		from {
			stroke-dashoffset: 1;
		}
	}
</style>
