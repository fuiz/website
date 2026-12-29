<script lang="ts">
	import { limits } from '$lib/clientOnly';
	import MediaChooser from '$lib/media/MediaChooser.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { type AnswerList, addAnswer, answerList } from '$lib/question-types/editor/answerList';
	import SlideEditorLayout from '$lib/question-types/editor/SlideEditorLayout.svelte';
	import type { OrderSlide } from '$lib/types';
	import { newId } from '$lib/typing';
	import FancyButton from '$lib/ui/FancyButton.svelte';
	import IconButton from '$lib/ui/IconButton.svelte';
	import QuietButton from '$lib/ui/QuietButton.svelte';
	import Textarea from '$lib/ui/Textarea.svelte';
	import Textbox from '$lib/ui/Textbox.svelte';
	import Textfield from '$lib/ui/Textfield.svelte';
	import Add from '~icons/material-symbols/add';
	import ArrowDownward from '~icons/material-symbols/arrow-downward';
	import ArrowUpward from '~icons/material-symbols/arrow-upward';
	import DeleteOutline from '~icons/material-symbols/delete-outline';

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
		max: limits.fuiz.order.maxAnswerCount
	};

	function swap(a: number, b: number) {
		[slide.answers[a], slide.answers[b]] = [slide.answers[b], slide.answers[a]];
	}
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
			maxLength={limits.fuiz.typeAnswer.maxTitleLength}
		/>
	{/snippet}
	<div class="answers" bind:this={answers} {@attach answerList(list)}>
		<Textfield
			id="from"
			placeholder={m.from()}
			disabled={false}
			required={false}
			bind:value={slide.axis_labels.from}
			maxLength={limits.fuiz.order.maxLabelLength}
		/>
		{#each slide.answers as answer, index (answer.id)}
			<div class="answer-row">
				<div class="moves">
					<IconButton
						alt={m.move_up()}
						disabled={index === 0}
						onclick={() => swap(index, index - 1)}
					>
						<ArrowUpward height="1.25em" />
					</IconButton>
					<IconButton
						alt={m.move_down()}
						disabled={index === slide.answers.length - 1}
						onclick={() => swap(index, index + 1)}
					>
						<ArrowDownward height="1.25em" />
					</IconButton>
				</div>
				<FancyButton palette={index} active={false}>
					<Textbox
						bind:value={slide.answers[index].text}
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
		{#if slide.answers.length < limits.fuiz.order.maxAnswerCount}
			<QuietButton
				onclick={() => addAnswer(answers, list)}
			>
				<Add height="1.25em" />
				{m.add_answer()}
			</QuietButton>
		{/if}

		<Textfield
			id="to"
			placeholder={m.to()}
			disabled={false}
			required={false}
			bind:value={slide.axis_labels.to}
			maxLength={limits.fuiz.order.maxLabelLength}
		/>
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

	.moves {
		display: flex;
		--icon-pad: 0.2em;
	}
</style>
