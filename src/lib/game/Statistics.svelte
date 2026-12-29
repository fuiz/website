<script lang="ts">
	import { paletteClass } from '$lib/palette';
	import { getLook } from '$lib/presentation.svelte';
	import { symbolFor } from '$lib/symbols';

	let { statistics = [] }: { statistics?: { count: number; correct: boolean }[] } = $props();

	const look = getLook();
	let maximum = $derived(statistics.reduce((a, b) => (a > b.count ? a : b.count), 0));
</script>

<!-- The answers below say these numbers too, in words -->
<div class="stats" aria-hidden="true" data-appear>
	{#each statistics as { count, correct }, index (index)}
		{const symbol = $derived(symbolFor(look.symbols, index))}
		<div
			class={['bar-stack', paletteClass(index), { faded: !correct }]}
			style:--height-pct={maximum === 0 ? 0 : count / maximum}
		>
			<div class="symbol">
				<symbol.icon title={symbol.label()} height="1em" width="1em" />
			</div>
			<div class="bar-fill">
				<div class="bar" data-grow="up"></div>
				<div class="count">{count}</div>
			</div>
		</div>
	{/each}
</div>

<style>
	.stats {
		--symbol-width: 2.9em;
		display: flex;
		padding: 1em;
		gap: 0.7em;
		height: 100%;
		/* Room for the bars to differ, however much the answers below ask for. */
		min-height: 8em;
		box-sizing: border-box;
		font-size: 1.5em;
		max-width: 100%;
	}

	/* Eight answers have to fit side by side on a phone. */
	@media (max-width: 600px) {
		.stats {
			--symbol-width: 1.4em;
			font-size: 1.2em;
			gap: 0.3em;
			padding: 0.5em;
		}
	}

	.bar-stack {
		display: flex;
		flex-direction: column-reverse;
		gap: 0.2em;
		height: 100%;
		flex: 1;
		min-width: 0;
	}

	/* Not the count: it still has to be read from the back of the room. */
	.faded :is(.symbol, .bar) {
		opacity: 0.5;
	}

	.symbol {
		display: flex;
		justify-content: center;
		border-radius: 0.7em;
		color: var(--palette-light);
		padding: 0.3em 0;
		box-sizing: border-box;
		min-width: var(--symbol-width);
		background: var(--btn-bg);
		border: 0.15em solid var(--btn-deep);
	}

	.bar-fill {
		display: flex;
		flex-direction: column-reverse;
		height: 100%;
	}

	.bar {
		border-radius: 0.7em;
		background: var(--btn-bg);
		border: 0.15em solid var(--btn-deep);
		min-height: 1em;
		height: calc((100% - 2em) * var(--height-pct));
	}

	.count {
		display: flex;
		justify-content: center;
		font-family: var(--alternative-font);
		color: var(--btn-ink);
	}
</style>
