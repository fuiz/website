<script lang="ts">
	import { flip } from 'svelte/animate';
	import { backOut } from 'svelte/easing';
	import { scale } from 'svelte/transition';
	import { limits } from '$lib/clientOnly';
	import * as m from '$lib/paraglide/messages.js';
	import { type AnswerList, addAnswer, answerList } from '$lib/question-types/editor/answerList';
	import type { MultipleChoiceAnswer } from '$lib/types';
	import { newId } from '$lib/typing';
	import QuietButton from '$lib/ui/QuietButton.svelte';
	import Add from '~icons/material-symbols/add';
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
		max: limits.fuiz.multipleChoice.maxAnswerCount
	};
</script>

<div class="grid" bind:this={grid} {@attach answerList(list)}>
	{#each answers as answer, index (answer.id)}
		<div transition:scale={{ easing: backOut, duration: 300 }} animate:flip={{ duration: 300 }}>
			<Answer
				attention={answers.filter((a) => a.correct).length == 0}
				bind:content={answers[index].content}
				bind:correct={answers[index].correct}
				{index}
				onclick={() => {
					answers.splice(index, 1);
					answers = answers;
				}}
			/>
		</div>
	{/each}
	{#if answers.length < limits.fuiz.multipleChoice.maxAnswerCount}
		<div class="add-cell" transition:scale={{ easing: backOut, duration: 300 }}>
			<QuietButton
				onclick={() => addAnswer(grid, list)}
			>
				<div class="add-label">
					<Add height="1.25em" title={m.add_answer()} />
					<div>{m.add_answer()}</div>
				</div>
			</QuietButton>
		</div>
	{/if}
</div>

<style>
	.grid {
		display: grid;
		gap: 0.2em;
		width: 100%;
		grid-template-columns: 1fr 1fr;
	}

	.add-cell {
		grid-column: 1 / -1;
		margin-top: 0.3em;
	}

	.add-label {
		height: 100%;
		text-align: center;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 0.2em 0.6em;
		gap: 0.2em;
		box-sizing: border-box;
	}

	@media only screen and (max-width: 600px) {
		.grid {
			grid-template-columns: 1fr;
		}
	}
</style>
