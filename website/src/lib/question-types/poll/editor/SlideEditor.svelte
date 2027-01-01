<script lang="ts">
	import { answerText, withText } from '$lib/answers';
	import { limits } from '$lib/limits';
	import MediaChooser from '$lib/media/MediaChooser.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import AnswerContent from '$lib/question-types/common/editor/AnswerContent.svelte';
	import {
		type AnswerList,
		addAnswer,
		answerList,
		moveItem,
		PICTURE,
		removeAnswer
	} from '$lib/question-types/common/editor/answerList';
	import MoveGrip from '$lib/question-types/common/editor/MoveGrip.svelte';
	import { appear, glide, vanish } from '$lib/question-types/common/editor/motion';
	import SlideEditorLayout from '$lib/question-types/common/editor/SlideEditorLayout.svelte';
	import { newId } from '$lib/text/typing';
	import type { PollSlide } from '$lib/types';
	import FancyButton from '$lib/ui/FancyButton.svelte';
	import IconButton from '$lib/ui/IconButton.svelte';
	import QuietButton from '$lib/ui/QuietButton.svelte';
	import Textarea from '$lib/ui/Textarea.svelte';
	import Add from '~icons/ui/add';
	import DeleteOutline from '~icons/ui/bin';

	let {
		slide = $bindable()
	}: {
		slide: PollSlide;
	} = $props();

	let answers = $state<HTMLElement>();

	const list: AnswerList = {
		texts: () =>
			slide.answers.map(({ content }) =>
				content.Media ? answerText(content) || PICTURE : content.Text
			),
		set: (index, text) => {
			slide.answers[index].content = withText(slide.answers[index].content, text);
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
			centered
			rich="lines"
			required={false}
			disabled={false}
			maxLength={limits.fuiz.poll.maxTitleLength}
		/>
	{/snippet}

	<div class="answers" bind:this={answers} {@attach answerList(list)}>
		{#each slide.answers as answer, index (answer.id)}
			<div class="answer-row" data-movable in:appear out:vanish animate:glide>
				<FancyButton palette={index} active={false}>
					<span class="row">
						<MoveGrip
							{index}
							count={slide.answers.length}
							text={answerText(answer.content)}
							onmove={(to) => moveItem(slide.answers, index, to)}
						/>
						<AnswerContent
							bind:content={slide.answers[index].content}
							{index}
							maxBytes={limits.fuiz.maxAnswerTextLength}
						/>
						<IconButton
							alt={m.delete_answer()}
							label={`${m.delete_answer()}: ${answerText(answer.content) || index + 1}`}
							onclick={() => removeAnswer(answers, list, index)}
						>
							<DeleteOutline height="1.25em" />
						</IconButton>
					</span>
				</FancyButton>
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
		gap: 0.3em;
		width: 100%;
	}

	.answer-row {
		position: relative;
	}

	.row {
		display: flex;
		align-items: center;
		padding: 0.15em 0.3em;
		gap: 0.3em;
		/* The answer has a colour, red for one, where a red ring wouldn't show */
		--icon-ring: currentColor;
	}

	.note {
		margin: 0;
		text-align: center;
		font-size: 0.8em;
		font-style: italic;
		opacity: 0.75;
	}

	/* More of the bin to hit with a finger than its drawing */
	.row > :global(button:last-child) {
		position: relative;
	}

	.row > :global(button:last-child)::after {
		content: '';
		position: absolute;
		inset: -0.5em -0.3em;
	}
</style>
