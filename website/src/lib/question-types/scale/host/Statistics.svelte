<script lang="ts">
	import ScalePicker from '$lib/game/ScalePicker.svelte';
	import { formatNumber } from '$lib/language/numbers';
	import * as m from '$lib/paraglide/messages.js';
	import StatisticsLayout from '$lib/question-types/common/host/StatisticsLayout.svelte';
	import type { StatisticsProps } from '$lib/question-types/common/host/types';

	let { bindableGameInfo = $bindable(), outcome, ...shared }: StatisticsProps<'Scale'> = $props();

	let { points, labels, style, results } = $derived(outcome);

	const decimal = (value: number) =>
		formatNumber(value, { minimumFractionDigits: 1, maximumFractionDigits: 1 });

	let nps = $derived(style === 'Nps' ? results.nps : null);
</script>

<StatisticsLayout
	bind:bindableGameInfo
	{...shared}
	responses={{ count: results.total_count }}
>
	<div class="wrap">
			<div class="stats" data-appear>
				{#if results.total_count === 0}
					<div class="none" data-spoken>{m.nobody_answered()}</div>
				{:else if nps}
					<div class="stat headline" data-spoken>
						<span class="value" dir="ltr">{Math.round(nps.score)}</span>
						<span class="caption">{m.nps_score()}</span>
					</div>
				{:else if results.average !== null}
					<div class="stat headline" data-spoken>
						<span class="value">{decimal(results.average)}</span>
						<span class="caption">{m.average_rating()}</span>
					</div>
				{/if}
			</div>
		<div class="area">
				<ScalePicker
					{points}
					{labels}
					{style}
					fill
					counts={results.counts}
					total={results.total_count}
				/>
		</div>
	</div>
</StatisticsLayout>

<style>
	.wrap {
		height: 100%;
		display: grid;
		/* Summary first at its natural height, then the chart taking the rest. */
		grid-template-rows: auto 1fr;
		min-height: 0;
	}

	.stats {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		align-items: flex-end;
		gap: clamp(0.8em, 4vw, 2.5em);
		padding: 0.5em 1em;
	}

	.stat {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.1em;
	}

	.value {
		font-family: var(--alternative-font);
		font-weight: 800;
		font-size: 1.9em;
		line-height: 1.1;
	}

	.headline .value {
		font-size: 3em;
	}

	.none {
		font-size: 1.4em;
		opacity: 0.7;
	}

	.caption {
		opacity: 0.7;
		font-size: 1.2em;
	}

	.area {
		min-height: 0;
		padding: 0.5em clamp(1em, 6vw, 5em) 1.5em;
		font-size: 1.2em;
	}

	@media (max-width: 600px) {
		.headline .value {
			font-size: 2em;
		}

		.value {
			font-size: 1.4em;
		}
	}

	/* A window with little height, as when zoomed in, keeps it for the chart. */
	@media (min-width: 601px) and (max-height: 620px) {
		.stat {
			flex-direction: row;
			align-items: baseline;
			gap: 0.5em;
		}

		.headline .value {
			font-size: 2em;
		}
	}
</style>
