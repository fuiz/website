<script lang="ts">
	import { tick } from 'svelte';
	import { flip } from 'svelte/animate';
	import { backOut } from 'svelte/easing';
	import { prefersReducedMotion } from 'svelte/motion';
	import { scale } from 'svelte/transition';
	import { limits } from '$lib/clientOnly';
	import * as m from '$lib/paraglide/messages.js';
	import {
		type AnswerList,
		addAnswer,
		answerList,
		moveItem,
		removeAnswer
	} from '$lib/question-types/editor/answerList';
	import type { MultipleChoiceAnswer } from '$lib/types';
	import { newId } from '$lib/typing';
	import QuietButton from '$lib/ui/QuietButton.svelte';
	import Add from '~icons/material-symbols/add';
	import Check from '~icons/material-symbols/check';
	import SwapVert from '~icons/material-symbols/swap-vert';
	import Answer from './Answer.svelte';

	let {
		answers = $bindable()
	}: {
		answers: MultipleChoiceAnswer[];
	} = $props();

	let grid = $state<HTMLElement>();

	/** Whether the answers show the arrows that move them, which most of the time are in the way */
	let reordering = $state(false);

	async function reorder() {
		reordering = !reordering;
		await tick();
		// The list got longer, or shorter: the button to finish with stays in view
		grid?.lastElementChild?.scrollIntoView({ block: 'nearest' });
	}

	const duration = $derived(prefersReducedMotion.current ? 0 : 300);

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

<div class="grid" class:reordering bind:this={grid} {@attach answerList(list)}>
	{#each answers as answer, index (answer.id)}
		<div transition:scale={{ easing: backOut, duration }} animate:flip={{ duration }}>
			<Answer
				attention={answers.filter((a) => a.correct).length == 0}
				bind:content={answers[index].content}
				bind:correct={answers[index].correct}
				{index}
				count={answers.length}
				onmove={reordering ? (to) => moveItem(answers, index, to) : undefined}
				onclick={() => removeAnswer(grid, list, index)}
			/>
		</div>
	{/each}
	<div class="actions">
		{#if answers.length < limits.fuiz.multipleChoice.maxAnswerCount}
			<QuietButton onclick={() => addAnswer(grid, list)}>
				<div class="label"><Add height="1.25em" />{m.add_answer()}</div>
			</QuietButton>
		{/if}
		{#if answers.length > 1}
			<QuietButton onclick={reorder}>
				<div class="label">
					{#if reordering}
						<Check height="1.25em" />{m.done()}
					{:else}
						<SwapVert height="1.25em" />{m.change_order()}
					{/if}
				</div>
			</QuietButton>
		{/if}
	</div>
</div>

<style>
	.grid {
		display: grid;
		gap: 0.2em;
		width: 100%;
		grid-template-columns: 1fr 1fr;
	}

	/* One above the other, so that the arrows go where they point */
	.grid.reordering {
		grid-template-columns: 1fr;
		max-width: 32em;
	}

	.actions {
		grid-column: 1 / -1;
		margin-top: 0.3em;
		display: flex;
		flex-wrap: wrap;
		gap: 0.3em;
	}

	/* Side by side where both fit in one line of words */
	.actions > :global(*) {
		flex: 1 1 0;
	}

	.label {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.3em;
		padding: 0.2em 0.3em;
		white-space: nowrap;
	}

	@media only screen and (max-width: 600px) {
		.actions {
			font-size: 0.85em;
		}

		.label {
			padding-inline: 0;
		}

		.grid {
			grid-template-columns: 1fr;
		}
	}
</style>
