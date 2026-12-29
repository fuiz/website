<script lang="ts">
	import { limits } from '$lib/clientOnly';
	import MediaChooser from '$lib/media/MediaChooser.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { type AnswerList, addAnswer, answerList } from '$lib/question-types/editor/answerList';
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
			<div class="answer-row">
				<FancyButton palette={index} active={false}>
					<Textbox
						bind:value={slide.answers[index].content.Text}
						placeholder={m.answer_text()}
						centered={false}
						lightText
						maxLength={limits.fuiz.maxAnswerTextLength}
					/>
				</FancyButton>
				<IconButton
					alt={m.delete_answer()}
					onclick={() => {
						slide.answers = slide.answers.filter((a) => a.id !== answer.id);
					}}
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
		display: flex;
		flex-direction: column;
		gap: 0.5em;
		margin: 0.5em 0;
		max-width: 30ch;
		width: 100%;
	}

	.answer-row {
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
</style>
