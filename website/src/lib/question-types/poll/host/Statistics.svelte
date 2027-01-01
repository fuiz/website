<script lang="ts">
	import { shownAnswer } from '$lib/answers';
	import ResultBars from '$lib/game/ResultBars.svelte';
	import { formatNumber } from '$lib/language/numbers';
	import * as m from '$lib/paraglide/messages.js';
	import StatisticsLayout from '$lib/question-types/common/host/StatisticsLayout.svelte';
	import type { StatisticsProps } from '$lib/question-types/common/host/types';

	let { bindableGameInfo = $bindable(), outcome, ...shared }: StatisticsProps<'Poll'> = $props();

	let { choices, results } = $derived(outcome);

	let bars = $derived(
		choices.map(shownAnswer).map((answer, index) => ({
			label: answer.text,
			media: answer.media,
			count: results.counts[index] ?? 0
		}))
	);
</script>

<StatisticsLayout
	bind:bindableGameInfo
	{...shared}
	responses={{ count: results.total_count }}
	tooLong={0.7}
	smallest={1.15}
>
	<div class="results">
		{#if results.total_count === 0}
			<div class="none" data-spoken data-appear>{m.nobody_answered()}</div>
		{:else}
			<div class="total" data-spoken data-appear>
				<span class="value">{formatNumber(results.total_count)}</span>
				<span class="caption">{m.votes_cast({ count: results.total_count })}</span>
			</div>
		{/if}
		<ResultBars {bars} total={results.total_count} />
	</div>
</StatisticsLayout>

<style>
	/* One group in the middle of the screen: the total belongs to the bars below it. */
	.results {
		height: 100%;
		display: flex;
		flex-direction: column;
		justify-content: safe center;
		gap: 0.6em;
		padding-bottom: 1.5em;
		box-sizing: border-box;
	}

	.total {
		display: flex;
		flex-direction: column;
		align-items: center;
		padding: 0.4em;
	}

	.value {
		font-family: var(--alternative-font);
		font-weight: 800;
		font-size: 2.6em;
		line-height: 1.1;
	}

	.none {
		text-align: center;
		font-size: 1.4em;
		opacity: 0.7;
	}

	.caption {
		opacity: 0.7;
		font-size: 1.2em;
	}

	/* A window with little height, as when zoomed in, keeps it for the bars. */
	@media (min-width: 601px) and (max-height: 620px) {
		.total {
			flex-direction: row;
			justify-content: center;
			align-items: baseline;
			gap: 0.5em;
		}

		.value {
			font-size: 2em;
		}
	}
</style>
