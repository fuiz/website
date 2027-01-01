<script lang="ts">
	import { limits } from '$lib/limits';
	import MediaChooser from '$lib/media/MediaChooser.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import {
		type AnswerList,
		addAnswer,
		answerList,
		removeAnswer
	} from '$lib/question-types/common/editor/answerList';
	import ExplanationField from '$lib/question-types/common/editor/ExplanationField.svelte';
	import { appear, glide, vanish } from '$lib/question-types/common/editor/motion';
	import SlideEditorLayout from '$lib/question-types/common/editor/SlideEditorLayout.svelte';
	import { answersAlike } from '$lib/question-types/type-answer/shared';
	import { newId, typeable } from '$lib/text/typing';
	import type { TypeAnswer } from '$lib/types';
	import IconButton from '$lib/ui/IconButton.svelte';
	import QuietButton from '$lib/ui/QuietButton.svelte';
	import Textarea from '$lib/ui/Textarea.svelte';
	import Add from '~icons/ui/add';
	import DeleteOutline from '~icons/ui/bin';

	let {
		slide = $bindable()
	}: {
		slide: TypeAnswer;
	} = $props();

	let answers = $state<HTMLElement>();

	/** What players write has one space at most between its words, so an answer with two is never met. */
	const plain = (text: string) => typeable(text).replace(/\s+/g, ' ');

	/**
	 * Tidies what was typed before anybody reads it, with the caret where it was. A word being
	 * composed, as in Japanese, would break off by that, and waits until the field is left.
	 */
	function tidy(event: Event) {
		const field = event.target;
		if (!(field instanceof HTMLTextAreaElement)) return;
		if (event instanceof InputEvent && event.isComposing) return;
		const text = typeable(field.value);
		if (text === field.value) return;
		const caret = typeable(field.value.slice(0, field.selectionStart)).length;
		field.value = text;
		field.setSelectionRange(caret, caret);
	}

	const list: AnswerList = {
		texts: () => slide.answers.map((answer) => answer.text),
		set: (index, text) => {
			slide.answers[index].text = plain(text);
		},
		add: (text) => slide.answers.push({ text: plain(text), id: newId() }),
		remove: (index) => slide.answers.splice(index, 1),
		max: limits.fuiz.typeAnswer.maxAnswerCount
	};

	let alike = $derived(
		answersAlike(
			slide.answers.map(({ text }) => text),
			slide.case_sensitive
		)
	);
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
		{#each slide.answers as answer, index (answer.id)}
			<div
				class="answer-row"
				in:appear
				out:vanish
				animate:glide
				oninputcapture={tidy}
				onfocusout={() => {
					if (plain(answer.text) !== answer.text) answer.text = plain(answer.text);
				}}
			>
				<Textarea
					bind:value={answer.text}
					placeholder={m.answer_text()}
					id="answer-{answer.id}"
					required={false}
					disabled={false}
					maxLength={limits.fuiz.maxAnswerTextLength}
				/>
				<IconButton
					alt={m.delete_answer()}
					label={`${m.delete_answer()}: ${answer.text || index + 1}`}
					onclick={() => removeAnswer(answers, list, index)}
				>
					<DeleteOutline height="1.25em" />
				</IconButton>
			</div>
		{/each}
		{#if slide.answers.length < limits.fuiz.typeAnswer.maxAnswerCount}
			<QuietButton
				onclick={() => addAnswer(answers, list)}
			>
				<Add height="1.25em" />
				{m.add_answer()}
			</QuietButton>
		{/if}
		<p class={['alike', { kept: slide.answers.length > 1 }]} role="status">
			{#if alike}{m.answers_alike({ first: alike[0], second: alike[1] })}{/if}
		</p>
	</div>
	<ExplanationField bind:value={slide.explanation} />
</SlideEditorLayout>

<style>
	.answers {
		position: relative;
		isolation: isolate;
		display: flex;
		flex-direction: column;
		gap: 0.5em;
		--field-weight: normal;
	}

	.answer-row {
		position: relative;

		/* The text ends ahead of the bin */
		& > :global(textarea) {
			padding-inline-end: 2.4em;
		}
	}

	.alike {
		margin: 0;
		text-align: center;
		font-size: 0.85em;
		overflow-wrap: anywhere;
		opacity: 0.75;
	}

	.alike:empty {
		display: none;
	}

	/* Its line is kept, so that the fields stay where they are while typing. On a phone nothing
	   of the question is below them */
	@media (min-width: 901px) {
		.alike.kept {
			display: block;
			min-height: 1lh;
		}
	}

	/* More of the bin to hit with a finger than its drawing */
	.answer-row > :global(button:last-child) {
		position: absolute;
		inset-block: 0;
		inset-inline-end: 0.55em;
		aspect-ratio: auto;
		background: none;
	}

	.answer-row > :global(button:last-child)::after {
		content: '';
		position: absolute;
		inset: -0.2em -0.5em;
	}
</style>
