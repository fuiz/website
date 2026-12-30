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
	import type { OrderSlide } from '$lib/types';
	import { newId } from '$lib/typing';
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
		<div class="picture"><MediaChooser bind:media={slide.media} /></div>
	{/snippet}
	{#snippet title()}
		<Textarea
			bind:value={slide.title}
			placeholder={m.question_text()}
			id="question_title"
			centered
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
			<div class="answer-row" in:appear out:vanish animate:glide>
				<MoveButtons
					{index}
					count={slide.answers.length}
					text={answer.text}
					onmove={(to) => moveItem(slide.answers, index, to)}
				/>
				<FancyButton palette={index} active={false}>
					<Textbox
						bind:value={slide.answers[index].text}
						placeholder={m.answer_text()}
						label={`${m.answer_text()} ${index + 1}`}
						centered={false}
						lightText
						maxLength={limits.fuiz.maxAnswerTextLength}
					/>
				</FancyButton>
				<IconButton
					alt={m.delete_answer()}
					label={`${m.delete_answer()}: ${answer.text || index + 1}`}
					onclick={() => removeAnswer(answers, list, index)}
				>
					<DeleteOutline height="1.25em" />
				</IconButton>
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
</SlideEditorLayout>

<style>
	/* Its answers are one under the other, so on a laptop they need more of the room */
	.picture {
		display: contents;
	}

	@media (min-width: 36em) and (max-height: 950px) {
		.picture {
			--dropzone-max-height: 23dvh;
		}
	}

	@media (min-width: 36em) and (max-height: 850px) {
		.picture {
			--dropzone-max-height: 15.5dvh;
		}
	}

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

	/* Named under the arrows, with the field over the answers */
	.end {
		--name-width: 3.2em;
		padding-inline-end: 1.7em;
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
