<script lang="ts">
	import { limits } from '$lib/limits';
	import * as m from '$lib/paraglide/messages.js';
	import {
		type AnswerList,
		addAnswer,
		answerList,
		moveItem,
		removeAnswer
	} from '$lib/question-types/editor/answerList';
	import { appear, glide, vanish } from '$lib/question-types/editor/motion';
	import type { MultipleChoiceAnswer } from '$lib/types';
	import { newId } from '$lib/typing';
	import QuietButton from '$lib/ui/QuietButton.svelte';
	import Add from '~icons/ui/add';
	import Answer from './Answer.svelte';

	let {
		answers = $bindable()
	}: {
		answers: MultipleChoiceAnswer[];
	} = $props();

	let grid = $state<HTMLElement>();

	const list: AnswerList = {
		texts: () => answers.map(({ content }) => content.Text),
		set: (index, text) => {
			answers[index].content.Text = text;
		},
		add: (text) => answers.push({ correct: false, content: { Text: text }, id: newId() }),
		remove: (index) => answers.splice(index, 1),
		move: (from, to) => moveItem(answers, from, to),
		max: limits.fuiz.multipleChoice.maxAnswerCount
	};
</script>

<div class="grid" bind:this={grid} {@attach answerList(list)}>
	{#each answers as answer, index (answer.id)}
		<div class="answer" data-movable in:appear out:vanish animate:glide>
			<Answer
				attention={answers.filter((a) => a.correct).length == 0}
				bind:content={answers[index].content}
				bind:correct={answers[index].correct}
				{index}
				count={answers.length}
				onmove={(to) => moveItem(answers, index, to)}
				onclick={() => removeAnswer(grid, list, index)}
			/>
		</div>
	{/each}
	{#if answers.length < limits.fuiz.multipleChoice.maxAnswerCount}
		<div class="add">
			<QuietButton onclick={() => addAnswer(grid, list)}>
				<Add height="1.25em" />
				{m.add_answer()}
			</QuietButton>
		</div>
	{/if}
</div>

<style>
	.grid {
		position: relative;
		isolation: isolate;
		display: grid;
		gap: 0.2em;
		width: 100%;
		grid-template-columns: 1fr 1fr;
	}

	.answer {
		position: relative;
	}

	.add {
		grid-column: 1 / -1;
		margin-top: 0.3em;
		display: grid;
	}

	@media only screen and (max-width: 600px) {
		.grid {
			grid-template-columns: 1fr;
		}
	}
</style>
