<script lang="ts">
	import { formatNumber } from '$lib/language/numbers';
</script>

<div class="shown bars">
	{#each [[0, 1000], [15, 750], [30, 500]] as [seconds, earned] (seconds)}
		<span class="when">{formatNumber(seconds, { style: 'unit', unit: 'second', unitDisplay: 'narrow' })}</span>
		<span class="bar" style:--share="{earned / 10}%"><span>{formatNumber(earned)}</span></span>
	{/each}
</div>

<style>
	.shown.bars {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-items: center;
		gap: 0.6em 0.9em;
		padding: 1.2em;
		font-variant-numeric: tabular-nums;
	}

	.when {
		text-align: end;
	}

	.bar {
		box-sizing: border-box;
		width: var(--share);
		padding: 0.25em 0.7em;
		border-radius: 0.4em;
		background: var(--correct);
		color: #fff;
		font-weight: 700;
		text-align: end;
	}
</style>
