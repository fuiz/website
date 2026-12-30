<script lang="ts">
	import { answerText, withText } from '$lib/answers';
	import { limits } from '$lib/limits';
	import * as m from '$lib/paraglide/messages.js';
	import {
		type AnswerList,
		addAnswer,
		answerList,
		moveItem,
		PICTURE,
		removeAnswer
	} from '$lib/question-types/editor/answerList';
	import { appear, glide, vanish } from '$lib/question-types/editor/motion';
	import { isTrueFalse, trueFalsePairs } from '$lib/question-types/trueFalse';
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

	/** Whether an answer is being written, which may only be true or false on the way */
	let writing = $state(false);
	let wasPair = false;

	/** Whether it is a true or false question, which has these two answers and no others */
	let pair = $derived.by(() => {
		if (!writing) {
			wasPair = isTrueFalse(
				answers.map(({ content }) => content.Text ?? ''),
				trueFalsePairs()
			);
		}
		return wasPair;
	});

	const list: AnswerList = {
		texts: () =>
			answers.map(({ content }) => (content.Media ? answerText(content) || PICTURE : content.Text)),
		set: (index, text) => {
			answers[index].content = withText(answers[index].content, text);
		},
		add: (text) => answers.push({ correct: false, content: { Text: text }, id: newId() }),
		remove: (index) => answers.splice(index, 1),
		move: (from, to) => moveItem(answers, from, to),
		get max() {
			return pair ? 2 : limits.fuiz.multipleChoice.maxAnswerCount;
		}
	};
</script>

<!-- Only listens to the fields inside -->
<div
	class="grid"
	bind:this={grid}
	{@attach answerList(list)}
	onfocusin={({ target }) => (writing = target instanceof HTMLTextAreaElement)}
	onfocusout={() => (writing = false)}
>
	{#each answers as answer, index (answer.id)}
		<div class="answer" data-movable in:appear out:vanish animate:glide>
			<Answer
				attention={answers.filter((a) => a.correct).length == 0}
				bind:content={answers[index].content}
				bind:correct={
					() => answers[index].correct,
					(correct) => {
						answers[index].correct = correct;
						// It can't be both
						if (pair && correct) answers[1 - index].correct = false;
					}
				}
				fixed={pair}
				{index}
				count={answers.length}
				onmove={(to) => moveItem(answers, index, to)}
				onclick={() => removeAnswer(grid, list, index)}
			/>
		</div>
	{/each}
	{#if answers.length < list.max}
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
