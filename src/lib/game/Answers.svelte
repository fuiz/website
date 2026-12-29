<script lang="ts">
	import { fitMetrics } from '$lib/ui/FitText.svelte';
	import EmptyAnswerButton from './EmptyAnswerButton.svelte';
	import TextAnswerButton from './TextAnswerButton.svelte';

	type Answer = {
		text: string | undefined;
		correct: boolean | undefined;
		/** How many chose it, once that is known */
		count?: number | undefined;
	};

	let {
		answers,
		fill = false,
		onanswer
	}: {
		answers: Answer[];
		/** Stretch equal-sized tiles over the available height and fit the text to them. */
		fill?: boolean;
		onanswer?: (index: number) => void;
	} = $props();

	type KnownAnswer = { index: number; text: string; correct: boolean | undefined; count?: number };
	type UnknownAnswer = { index: number; correct: boolean | undefined };

	/**
	 * Filters an array of answers, separating them into two groups: known and unknown.
	 * 'Known' answers are assumed to have defined `text` and `correct` properties,
	 * while 'unknown' answers are placeholders that may lack these properties.
	 *
	 * @param answers - The array of answer objects to filter.
	 * @returns An object containing two arrays: one for answers with complete data (`knownAnswers`) and one for answers with incomplete data (`unknownAnswers`).
	 */
	function filterAnswers(answers: Answer[]): {
		knownAnswers: KnownAnswer[];
		unknownAnswers: UnknownAnswer[];
	} {
		const knownAnswers: KnownAnswer[] = [];
		const unknownAnswers: UnknownAnswer[] = [];
		answers.forEach(({ text, correct, count }, index) => {
			if (text) {
				knownAnswers.push({
					index,
					text,
					correct,
					count
				});
			} else {
				unknownAnswers.push({
					index,
					correct
				});
			}
		});
		return {
			unknownAnswers,
			knownAnswers
		};
	}

	let answersFiltered = $derived(filterAnswers(answers));
	let fit = $derived(
		fill ? fitMetrics(answersFiltered.knownAnswers.map(({ text }) => text)) : undefined
	);
</script>

<div class="container">
	<div class={['inner', { fill, mixed: fill && answersFiltered.unknownAnswers.length > 0 }]}>
		{#each answersFiltered.knownAnswers as answer (answer.index)}
			<TextAnswerButton
				index={answer.index}
				answerText={answer.text}
				correct={answer.correct}
				count={answer.count}
				{fit}
				onclick={onanswer && (() => onanswer(answer.index))}
			/>
		{/each}
		{#each answersFiltered.unknownAnswers as { index } (index)}
			<EmptyAnswerButton
				{index}
				onclick={onanswer && (() => onanswer(index))}
			/>
		{/each}
	</div>
</div>

<style>
	.container {
		container-type: inline-size;
		height: 100%;
	}

	.inner {
		grid-template-columns: 1fr 1fr;
		height: 100%;
		display: grid;
		gap: 0.2em;
		padding: 0.2em;
		box-sizing: border-box;
		align-content: end;
	}

	/* An odd one out takes the whole row rather than leaving a hole beside it. */
	.inner > :global(:last-child:nth-child(odd)) {
		grid-column: 1 / -1;
	}

	/* Rows share the height equally; when the longest answer needs more than its share,
	   all rows grow to match and the grid runs past its box rather than squeezing it. */
	.inner.fill {
		height: auto;
		min-height: 100%;
		grid-auto-rows: minmax(2.5em, 1fr);
	}

	/* To choose from, three share the screen evenly, so none looks like the one to pick. */
	.inner.fill:has(> :global(:nth-child(3):last-child)) {
		grid-template-columns: 1fr;
	}

	@container (width <= 40ch) {
		.inner:not(.mixed) {
			grid-template-columns: 1fr;
		}
	}

	/* On its side with the text set large, a phone would show one answer at a time. */
	@media (max-height: 20rem) and (min-width: 25rem) and (min-aspect-ratio: 3 / 2) {
		.inner.fill:not(:has(> :global(:nth-child(3):last-child))) {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	/* In a team, a player reads only some of the answers and knows the rest by their symbols.
	   A symbol fits a tile of any size, so they share the screen and never run past it. */
	.inner.mixed {
		--fit-min: 0.6em;
		height: 100%;
		min-height: 0;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		grid-auto-rows: minmax(0, 1fr);
	}
</style>
