<script lang="ts">
	import { limits } from '$lib/limits';
	import MediaChooser from '$lib/media/MediaChooser.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import {
		type AnswerList,
		addAnswer,
		answerList,
		moveItem,
		removeAnswer
	} from '$lib/question-types/editor/answerList';
	import MoveButtons from '$lib/question-types/editor/MoveButtons.svelte';
	import { appear, glide, vanish } from '$lib/question-types/editor/motion';
	import SlideEditorLayout from '$lib/question-types/editor/SlideEditorLayout.svelte';
	import type { PollSlide } from '$lib/types';
	import { newId } from '$lib/typing';
	import FancyButton from '$lib/ui/FancyButton.svelte';
	import IconButton from '$lib/ui/IconButton.svelte';
	import QuietButton from '$lib/ui/QuietButton.svelte';
	import Textarea from '$lib/ui/Textarea.svelte';
	import Textbox from '$lib/ui/Textbox.svelte';
	import Add from '~icons/material-symbols/add';
	import DeleteOutline from '~icons/material-symbols/delete-outline';

	let {
		slide = $bindable()
	}: {
		slide: PollSlide;
	} = $props();

	let answers = $state<HTMLElement>();

	const list: AnswerList = {
		texts: () => slide.answers.map((answer) => answer.content.Text),
		set: (index, text) => {
			slide.answers[index].content.Text = text;
		},
		add: (text) => slide.answers.push({ content: { Text: text }, id: newId() }),
		remove: (index) => slide.answers.splice(index, 1),
		move: (from, to) => moveItem(slide.answers, from, to),
		max: limits.fuiz.poll.maxAnswerCount
	};
</script>

<SlideEditorLayout>
	{#snippet media()}
		<MediaChooser bind:media={slide.media} />
	{/snippet}
	{#snippet title()}
		<Textarea
			bind:value={slide.title}
			placeholder={m.question_text()}
			id="question_title"
			required={false}
			disabled={false}
			maxLength={limits.fuiz.poll.maxTitleLength}
		/>
	{/snippet}

	<div class="answers" bind:this={answers} {@attach answerList(list)}>
		{#each slide.answers as answer, index (answer.id)}
			<div class="answer-row" in:appear out:vanish animate:glide>
				<MoveButtons
					{index}
					count={slide.answers.length}
					text={answer.content.Text}
					onmove={(to) => moveItem(slide.answers, index, to)}
				/>
				<FancyButton palette={index} active={false}>
					<Textbox
						bind:value={slide.answers[index].content.Text}
						placeholder={m.answer_text()}
						label={`${m.answer_text()} ${index + 1}`}
						centered={false}
						lightText
						maxLength={limits.fuiz.maxAnswerTextLength}
						maxBytes={limits.fuiz.maxAnswerTextLength}
					/>
				</FancyButton>
				<IconButton
					alt={m.delete_answer()}
					label={`${m.delete_answer()}: ${answer.content.Text || index + 1}`}
					onclick={() => removeAnswer(answers, list, index)}
				>
					<DeleteOutline height="1.25em" />
				</IconButton>
			</div>
		{/each}

		{#if slide.answers.length < limits.fuiz.poll.maxAnswerCount}
			<QuietButton onclick={() => addAnswer(answers, list)}>
				<Add height="1.25em" />
				{m.add_answer()}
			</QuietButton>
		{/if}

		<p class="note">{m.opinion_no_correct()}</p>
	</div>
</SlideEditorLayout>

<style>
	.answers {
		position: relative;
		isolation: isolate;
		display: flex;
		flex-direction: column;
		gap: 0.5em;
		margin: 0.5em 0;
		/* As wide as the question above */
		max-width: 32ch;
		width: 100%;
	}

	.answer-row {
		position: relative;
		display: flex;
		gap: 0.5em;
		align-items: center;
	}

	.note {
		margin: 0;
		text-align: center;
		font-size: 0.8em;
		font-style: italic;
		opacity: 0.75;
	}

	/* More of the bin to hit with a finger than its drawing */
	.answer-row > :global(button:last-child) {
		position: relative;
	}

	.answer-row > :global(button:last-child)::after {
		content: '';
		position: absolute;
		inset: -0.5em -0.3em;
	}
</style>
