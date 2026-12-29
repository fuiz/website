<script lang="ts">
	import { paletteClass } from '$lib/palette';
	import * as m from '$lib/paraglide/messages.js';
	import { symbolSets } from '$lib/symbols';
	import FitText from '$lib/ui/FitText.svelte';
	import PhoneFrame from './PhoneFrame.svelte';

	/** A team of three with the same question, each phone with only some of the answers on it. */
	const answers = [m.example_koala(), m.example_cat(), m.example_sloth(), m.example_bat()];
	const team = [
		[0, 1],
		[0, 2],
		[1, 3]
	];

	const symbols = symbolSets.garden.symbols;
</script>

<div class="team">
	{#each team as known, player (player)}
		<div class="member">
			<PhoneFrame question={m.example_question()}>
				<div class="answers">
					{#each answers as text, index (index)}
						{const symbol = $derived(symbols[index])}
						<div class={['answer', paletteClass(index), { known: known.includes(index) }]}>
							<symbol.icon height="1em" width="1em" />
							{#if known.includes(index)}
								<FitText {text} contained={false} />
							{/if}
						</div>
					{/each}
				</div>
			</PhoneFrame>
		</div>
	{/each}
</div>

<style>
	.team {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 12em));
		justify-content: end;
		gap: 1.1em;
	}

	.member {
		aspect-ratio: 0.56;
	}

	.answers {
		display: grid;
		grid-template: repeat(2, minmax(0, 1fr)) / repeat(2, minmax(0, 1fr));
		gap: 0.25em;
		height: 100%;
	}

	/* The symbol above the name rather than beside it, so both can be read this small. */
	.answer {
		--fit-width: 94cqw;
		--fit-height: 2.5em;
		--fit-advance: 0.62;
		--fit-min: 0.5em;
		--fit-max: 1.15em;
		container-type: inline-size;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.35em;
		min-width: 0;
		border: 1px solid var(--btn-deep);
		border-radius: 0.5em;
		background: var(--btn-bg);
		box-shadow: inset 0 -0.15em 0 var(--btn-deep);
		color: var(--btn-fg, #fff);
		font-weight: 600;
	}

	.answer > :global(svg) {
		flex: none;
		font-size: min(2.6em, 50cqw);
	}

	.answer.known > :global(svg) {
		font-size: min(1.7em, 34cqw);
	}

	@media (width <= 43.75rem) {
		.team {
			justify-content: center;
			gap: 0.9em;
			font-size: min(0.65em, 2.6vw);
		}

		.answer {
			--fit-max: 1.35em;
		}
	}
</style>
