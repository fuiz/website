<script lang="ts">
	import { shownAnswer } from '$lib/answers';
	import AnswerTile from '$lib/question-types/common/player/AnswerTile.svelte';
	import type { OwnAnswerProps } from '$lib/question-types/common/player/types';

	let { slide, showAnswers }: OwnAnswerProps<'MultipleChoice'> = $props();

	let given = $derived(slide.phase === 'Open' ? slide.task.given : slide.outcome.given);

	/** The choices, except where the player has only seen their symbols so far. */
	let seen = $derived(
		slide.phase === 'Results'
			? slide.outcome.choices.map(({ content }) => content)
			: showAnswers
				? slide.task.choices
				: []
	);
</script>

<ul role="list">
	{#each (given ?? []).toSorted((a, b) => a - b) as index (index)}
		{const choice = $derived(seen[index])}
		<li><AnswerTile {index} answer={choice ? shownAnswer(choice, index) : undefined} mine /></li>
	{/each}
</ul>

<style>
	ul {
		display: inline-flex;
		flex-wrap: wrap;
		justify-content: inherit;
		gap: 0.4em;
		max-width: 100%;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: flex;
		max-width: 100%;
	}
</style>
