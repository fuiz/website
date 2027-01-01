<script lang="ts">
	import { formatNumber } from '$lib/language/numbers';
	import * as m from '$lib/paraglide/messages.js';
	import StatisticsLayout from '$lib/question-types/common/host/StatisticsLayout.svelte';
	import type { StatisticsProps } from '$lib/question-types/common/host/types';
	import PinBoard from '$lib/question-types/pin/shared/PinBoard.svelte';
	import Check from '~icons/ui/check';

	let {
		bindableGameInfo = $bindable(),
		outcome,
		media,
		...shared
	}: StatisticsProps<'Pin'> = $props();

	let { correct_area } = $derived(outcome);
	let results = $derived(outcome.results ?? { pins: [], correct_count: null, total_count: 0 });
</script>

<StatisticsLayout
	bind:bindableGameInfo
	{...shared}
	responses={{ count: results.total_count }}
>
	<div class="content">
		<div class="stats" data-appear>
			{#if results.total_count === 0}
				<div class="none" data-spoken>{m.nobody_answered()}</div>
			{:else if results.correct_count !== null}
				<div class="stat" data-spoken>
					<span class="value">{formatNumber(results.correct_count)}/{formatNumber(results.total_count)}</span>
					<span class="caption">
						<Check height="0.9em" title={m.correct()} />
						{m.on_target()}
					</span>
				</div>
			{:else}
				<div class="stat" data-spoken>
					<span class="value">{formatNumber(results.total_count)}</span>
					<span class="caption">{m.pins_dropped({ count: results.total_count })}</span>
				</div>
			{/if}
		</div>
		<div class="board">
			<PinBoard
				{media}
				pins={results.pins}
				shape={correct_area}
				showShape
			/>
		</div>
	</div>
</StatisticsLayout>

<style>
	.content {
		height: 100%;
		display: flex;
		flex-direction: column;
		min-height: 0;
	}

	.stats {
		display: flex;
		justify-content: center;
		gap: 2em;
		padding: 0.4em;
	}

	/* On one line, which leaves the height to the picture. */
	.stat {
		display: flex;
		align-items: baseline;
		gap: 0.6em;
	}

	.none {
		font-size: 1.4em;
		opacity: 0.7;
	}

	.value {
		font-family: var(--alternative-font);
		font-weight: 800;
		font-size: 2em;
		line-height: 1.1;
	}

	.caption {
		display: inline-flex;
		align-items: center;
		gap: 0.25em;
		opacity: 0.7;
		font-size: 1.2em;
	}

	.board {
		flex: 1;
		min-height: 0;
		padding: 0.4em 0.5em 0.8em;
		box-sizing: border-box;
	}
</style>
