<script lang="ts">
	import { limits } from '$lib/clientOnly';
	import MediaChooser from '$lib/media/MediaChooser.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import SlideEditorLayout from '$lib/question-types/editor/SlideEditorLayout.svelte';
	import type { TypeAnswer } from '$lib/types';
	import IconButton from '$lib/ui/IconButton.svelte';
	import QuietButton from '$lib/ui/QuietButton.svelte';
	import Textarea from '$lib/ui/Textarea.svelte';
	import Textfield from '$lib/ui/Textfield.svelte';
	import DeleteOutline from '~icons/material-symbols/delete-outline';
	import VariableAddOutline from '~icons/material-symbols/variable-add-outline';

	let {
		slide = $bindable()
	}: {
		slide: TypeAnswer;
	} = $props();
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
			maxHeight="4em"
			maxLength={limits.fuiz.typeAnswer.maxTitleLength}
		/>
	{/snippet}
	<div class="answers">
		{#each slide.answers as answer (answer.id)}
			<div class="answer-row">
				<Textfield
					bind:value={answer.text}
					placeholder={m.answer_text()}
					id="answer_text"
					required={false}
					disabled={false}
					maxLength={limits.fuiz.maxAnswerTextLength}
				/>
				<IconButton
					alt={m.delete_answer()}
					onclick={() => (slide.answers = slide.answers.filter((a) => a.id !== answer.id))}
				>
					<DeleteOutline height="1.5em" />
				</IconButton>
			</div>
		{/each}
		{#if slide.answers.length < limits.fuiz.typeAnswer.maxAnswerCount}
			<QuietButton
				onclick={() => (slide.answers = [...slide.answers, { text: '', id: Date.now() }])}
			>
				<VariableAddOutline height="1.25em" />
				{m.add_answer()}
			</QuietButton>
		{/if}
	</div>
</SlideEditorLayout>

<style>
	.answers {
		display: flex;
		flex-direction: column;
		gap: 0.4em;
		width: 20ch;
	}

	.answer-row {
		display: flex;
		gap: 0.2em;
		align-items: center;
		justify-content: center;
	}
</style>
