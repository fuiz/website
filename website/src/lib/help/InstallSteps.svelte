<script lang="ts" module>
	/** The signs on Safari's own buttons, which aren't among the site's icons */
	const signs = {
		lines: 'M4 6.5H20M4 12H20M4 17.5H14',
		share: 'M8.5 9H5.5V21H18.5V9H15.5M12 15V3M7.8 7L12 2.8L16.2 7',
		add: 'M3.5 3.5H20.5V20.5H3.5ZM12 8V16M8 12H16'
	};

	/** Something of Safari to press, by its sign, its name or both */
	export type Press = { sign?: keyof typeof signs; name?: string; on?: boolean; button?: boolean };
</script>

<script lang="ts">
	import SwitchTrack from '$lib/ui/SwitchTrack.svelte';
	import ArrowRight from '~icons/ui/chevron-right';

	/** What to press in Safari, one after the other. The text beside it says the same. */
	let { steps }: { steps: Press[][] } = $props();
</script>

<ol class="shown steps" inert>
	{#each steps as presses, index (index)}
		<li>
			<span class="number">{index + 1}</span>
			<span class="presses">
			{#each presses as { sign, name, on, button }, at (at)}
				{#if at > 0}
					<span class="then"><ArrowRight height="1em" width="1em" aria-hidden="true" /></span>
				{/if}
				<span class={['press', { round: !name, button }]}>
					{#if sign}
						<svg viewBox="0 0 24 24" width="1.3em" height="1.3em" aria-hidden="true">
							<path d={signs[sign]} />
						</svg>
					{/if}
					{name}
					{#if on}<SwitchTrack checked />{/if}
				</span>
			{/each}
			</span>
		</li>
	{/each}
</ol>

<style>
	.shown.steps {
		display: grid;
		gap: 0.8em;
		padding: 1.1em;
		list-style: none;
		font-size: 0.9em;
	}

	li {
		display: grid;
		grid-template-columns: 1.2em 1fr;
		gap: 0.5em;
	}

	.presses {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5em;
	}

	.number {
		/* Beside the first, also where the others are under it */
		line-height: 2.5em;
		font-family: var(--alternative-font);
		font-weight: 800;
	}

	.press {
		display: flex;
		align-items: center;
		gap: 0.5em;
		box-sizing: border-box;
		min-height: 2.5em;
		padding: 0.35em 0.8em;
		border-radius: 0.65em;
		background: var(--hover);
		font-weight: 600;
		line-height: 1.25;
	}

	.press.round {
		justify-content: center;
		width: 2.5em;
		padding: 0;
		border-radius: 50%;
	}

	/* Pressed last, where Safari has it in colour too */
	.press.button {
		border-radius: 1.25em;
		background: var(--on-surface);
		color: var(--surface);
	}

	.then {
		display: flex;
		opacity: 0.6;
	}

	.then:dir(rtl) {
		transform: scaleX(-1);
	}

	svg {
		flex: none;
	}

	path {
		fill: none;
		stroke: currentcolor;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
</style>
