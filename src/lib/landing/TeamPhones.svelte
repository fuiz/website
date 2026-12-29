<script lang="ts">
	import Answers from '$lib/game/Answers.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import PhoneFrame from './PhoneFrame.svelte';

	/** A team of three with the same question, each phone with only some of the answers on it. */
	const answers = [m.example_koala(), m.example_cat(), m.example_sloth(), m.example_bat()];
	const team = [
		[0, 1],
		[0, 2],
		[1, 3]
	];
</script>

<div class="team">
	{#each team as known, player (player)}
		<PhoneFrame question={m.example_question()}>
			<div class="answers"><Answers
				fill
				answers={answers.map((text, index) => ({
					text: known.includes(index) ? text : undefined,
					correct: undefined
				}))}
			/></div>
		</PhoneFrame>
	{/each}
</div>

<style>
	.team {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 12em));
		justify-content: end;
		gap: 1.1em;
		height: 21.5em;
	}

	/* A phone shows the names large and the symbols beside them small. */
	.answers {
		height: 100%;
		font-size: 0.7em;
		--fit-max: 1.7em;
	}

	@media (width <= 43.75rem) {
		.team {
			justify-content: center;
			gap: 0.9em;
			font-size: min(0.65em, 2.6vw);
		}

		.answers {
			font-size: 0.55em;
			--fit-max: 2.2em;
			--fit-min: 1em;
		}
	}
</style>
