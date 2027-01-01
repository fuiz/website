<script lang="ts">
	import { formatNumber } from '$lib/language/numbers';
	import { formatPercent } from '$lib/language/percent';
	import SmallPicture from '$lib/media/SmallPicture.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import Formatted from '$lib/text/Formatted.svelte';
	import { plainText } from '$lib/text/markup';
	import type { Media } from '$lib/types';
	import { longestWord } from '$lib/ui/FitText.svelte';
	import { paletteClass } from '$lib/ui/palette';
	import Check from '~icons/ui/check';

	export type ResultBar = {
		/** What the bar is labelled with. */
		label: string;
		/** Shown in place of the label, which describes it */
		media?: Media | null | undefined;
		count: number;
		/** Marks the bar as the right answer; `undefined` means "not scored". */
		correct?: boolean | undefined;
		/** Overrides the palette slot, so bars can match their answer buttons. */
		palette?: number;
	};

	/**
	 * A labelled horizontal bar chart, shared by every results screen that boils
	 * down to "how many people picked each of these".
	 *
	 * Bars are sized against the busiest one rather than the player count, so a
	 * lopsided split still reads clearly.
	 */
	let {
		bars,
		/** Shown as a percentage under each count when a total is given. */
		total = undefined,
		emptyMessage = undefined
	}: {
		bars: ResultBar[];
		total?: number | undefined;
		emptyMessage?: string | undefined;
	} = $props();

	let maxCount = $derived(Math.max(...bars.map((bar) => bar.count), 0));

	function percentage(count: number): string | undefined {
		if (!total) return undefined;
		return formatPercent(count / total);
	}
</script>

{#if bars.length === 0}
	<div class="empty" data-spoken>{emptyMessage ?? m.no_responses()}</div>
{:else}
	<ul class={['grid', { none: maxCount === 0, 'with-pct': total }]}>
		{#each bars as bar, index (index)}
			<li data-spoken>
			<div
				class={['label', { faded: bar.correct === false }]}
				style:--longest={longestWord(plainText(bar.label))}
			>
				<span class="label-text" data-appear={index}>
					{#if bar.correct === true}
						<Check height="0.9em" title={m.correct()} />
					{/if}
					{#if bar.media}
						<SmallPicture media={bar.media} />
					{:else}
						<bdi><Formatted text={bar.label} compact /></bdi>
					{/if}
				</span>
			</div>
			<div class={['bar-row', paletteClass(bar.palette ?? index), { faded: bar.correct === false }]}>
				<div class="bar" data-grow="end" style:--share={bar.count / Math.max(maxCount, 1)}>
					<span class="count">{formatNumber(bar.count)}</span>
				</div>
				{#if percentage(bar.count)}
					<span class="pct">{percentage(bar.count)}</span>
				{/if}
			</div>
			</li>
		{/each}
	</ul>
{/if}

<style>
	.grid {
		display: grid;
		/* Long answers wrap at half the width, as the bars are what the screen is for. */
		grid-template-columns: fit-content(50%) minmax(0, 1fr);
		align-items: center;
		gap: 0.4em 0.6em;
		/* Text made smaller to fit has more room beside it, not wider margins. */
		width: min(46em / var(--fit, 1), 92%);
		margin: 0 auto;
		padding: 0.5em 0;
		font-size: 1.35em;
		list-style: none;
	}

	/* With no bars to compare, what is left goes in the middle. */
	.grid.none {
		grid-template-columns: auto auto;
		justify-content: center;
	}

	.with-pct {
		--pct-room: 3.2em;
	}

	li {
		display: contents;
	}

	.label {
		text-align: end;
		text-wrap: balance;
		line-height: 1.25;
		font-family: var(--alternative-font);
		/* Its only weight, said for letters it lacks: those come from another font. */
		font-weight: 800;
		min-width: 0;
	}

	.label-text {
		display: inline-block;
		max-width: 100%;
		/* The longest word stays whole in half the width. */
		font-size: min(1em, 32em / var(--longest));
		overflow-wrap: anywhere;
	}

	.label-text :global(svg) {
		vertical-align: -0.08em;
	}

	.label.faded,
	.bar-row.faded {
		opacity: 0.5;
	}

	.bar-row {
		display: flex;
		align-items: center;
		gap: 0.5em;
		height: 1.7em;
		min-width: 0;
	}

	.bar {
		height: 100%;
		/* Keep the count legible even when nobody picked this one. */
		min-width: 1.8em;
		/* The longest leaves room for its percentage, and the others are measured against it. */
		width: calc((100% - var(--pct-room, 0em)) * var(--share));
		border-radius: 0.4em;
		background: var(--btn-bg);
		border: 0.14em solid transparent;
		box-sizing: border-box;
		display: flex;
		align-items: center;
		justify-content: flex-end;
		padding: 0 0.4em;
		color: #ffffff;
	}

	.count {
		font-family: var(--alternative-font);
		font-weight: bold;
	}

	.pct {
		font-size: 0.85em;
		opacity: 0.7;
		font-family: var(--alternative-font);
		flex: none;
	}

	.empty {
		text-align: center;
		opacity: 0.6;
		font-size: 1.4em;
		padding: 1em;
	}

	@media (max-width: 600px) {
		.grid {
			font-size: 1.05em;
			width: 96%;
		}
	}
</style>
