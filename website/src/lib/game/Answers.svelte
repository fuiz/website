<script lang="ts">
	import type { Media } from '$lib/types';
	import { fitMetrics } from '$lib/ui/FitText.svelte';
	import EmptyAnswerButton from './EmptyAnswerButton.svelte';
	import TextAnswerButton from './TextAnswerButton.svelte';

	type Answer = {
		text: string | undefined;
		media?: Media | null | undefined;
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

	type KnownAnswer = {
		index: number;
		text: string;
		media?: Media | null | undefined;
		correct: boolean | undefined;
		count?: number;
	};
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
		answers.forEach(({ text, media, correct, count }, index) => {
			if (text) {
				knownAnswers.push({
					index,
					text,
					media,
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

	let pictures = $derived(answers.some(({ media }) => media));
	let answersFiltered = $derived(filterAnswers(answers));
	let fit = $derived(
		fill
			? fitMetrics(answersFiltered.knownAnswers.flatMap(({ text, media }) => (media ? [] : [text])))
			: undefined
	);
</script>

<div class="container">
	<div class={['inner', { fill, mixed: fill && answersFiltered.unknownAnswers.length > 0, pictures, rows: answers.length > 4 }]}
		style:--columns={answers.length > 4 ? Math.ceil(answers.length / 2) : answers.length}>
		{#each answersFiltered.knownAnswers as answer (answer.index)}
			<TextAnswerButton
				index={answer.index}
				answerText={answer.text}
				media={answer.media}
				correct={answer.correct}
				count={answer.count}
				beside={pictures && answers.length > 4 && !fill}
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

	/* Pictures go side by side: a screen has more width than height to give them. */
	.inner.pictures {
		grid-template-columns: repeat(var(--columns), minmax(0, 1fr));
	}

	/* A screen has to show both rows, with the question above them */
	.inner.pictures.rows {
		--picture-height: var(--picture-height-in-rows, 26cqh);
	}

	.inner.pictures > :global(:last-child:nth-child(odd)) {
		grid-column: auto;
	}

	/* On a phone, two to a row. Three share the screen as three answers in words do. */
	@container (width <= 40ch) {
		.inner.pictures:not(.mixed) {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}

		.inner.pictures.fill:has(> :global(:nth-child(3):last-child)) {
			grid-template-columns: minmax(0, 1fr);
		}

		.inner.pictures > :global(:last-child:nth-child(odd):not(:nth-child(3))) {
			grid-column: 1 / -1;
		}
	}

	.inner.fill.pictures {
		grid-auto-rows: minmax(6.5em, 1fr);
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
