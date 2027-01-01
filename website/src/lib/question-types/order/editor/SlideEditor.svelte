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
	} from '$lib/question-types/common/editor/answerList';
	import ExplanationField from '$lib/question-types/common/editor/ExplanationField.svelte';
	import MoveGrip from '$lib/question-types/common/editor/MoveGrip.svelte';
	import { appear, glide, vanish } from '$lib/question-types/common/editor/motion';
	import SlideEditorLayout from '$lib/question-types/common/editor/SlideEditorLayout.svelte';
	import { newId } from '$lib/text/typing';
	import type { OrderSlide } from '$lib/types';
	import FancyButton from '$lib/ui/FancyButton.svelte';
	import IconButton from '$lib/ui/IconButton.svelte';
	import QuietButton from '$lib/ui/QuietButton.svelte';
	import Textarea from '$lib/ui/Textarea.svelte';
	import Textbox from '$lib/ui/Textbox.svelte';
	import Textfield from '$lib/ui/Textfield.svelte';
	import Add from '~icons/ui/add';
	import DeleteOutline from '~icons/ui/bin';

	let {
		slide = $bindable()
	}: {
		slide: OrderSlide;
	} = $props();

	let answers = $state<HTMLElement>();

	const list: AnswerList = {
		texts: () => slide.answers.map((answer) => answer.text),
		set: (index, text) => {
			slide.answers[index].text = text;
		},
		add: (text) => slide.answers.push({ text, id: newId() }),
		remove: (index) => slide.answers.splice(index, 1),
		move: (from, to) => moveItem(slide.answers, from, to),
		max: limits.fuiz.order.maxAnswerCount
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
			maxLength={limits.fuiz.typeAnswer.maxTitleLength}
		/>
	{/snippet}
	<div class="answers" bind:this={answers} {@attach answerList(list)}>
		<div class="end">
			<Textfield
				id="from"
				placeholder={m.from()}
				name="beside"
				disabled={false}
				required={false}
				bind:value={slide.axis_labels.from}
				maxLength={limits.fuiz.order.maxLabelLength}
			/>
		</div>
		{#each slide.answers as answer, index (answer.id)}
			<div class="answer-row" data-movable in:appear out:vanish animate:glide>
				<FancyButton palette={index} active={false}>
					<span class="row">
						<MoveGrip
							{index}
							count={slide.answers.length}
							text={answer.text}
							onmove={(to) => moveItem(slide.answers, index, to)}
						/>
						<Textbox
							bind:value={slide.answers[index].text}
							placeholder={m.answer_text()}
							label={`${m.answer_text()} ${index + 1}`}
							centered={false}
							lightText
							rich="line"
							maxLength={limits.fuiz.maxAnswerTextLength}
						/>
						<IconButton
							alt={m.delete_answer()}
							label={`${m.delete_answer()}: ${answer.text || index + 1}`}
							onclick={() => removeAnswer(answers, list, index)}
						>
							<DeleteOutline height="1.25em" />
						</IconButton>
					</span>
				</FancyButton>
			</div>
		{/each}
		{#if slide.answers.length < limits.fuiz.order.maxAnswerCount}
			<QuietButton
				onclick={() => addAnswer(answers, list)}
			>
				<Add height="1.25em" />
				{m.add_answer()}
			</QuietButton>
		{/if}

		<div class="end">
			<Textfield
				id="to"
				placeholder={m.to()}
				name="beside"
				disabled={false}
				required={false}
				bind:value={slide.axis_labels.to}
				maxLength={limits.fuiz.order.maxLabelLength}
			/>
		</div>
	</div>
	<ExplanationField bind:value={slide.explanation} />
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

	.end {
		--name-width: 3.2em;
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
