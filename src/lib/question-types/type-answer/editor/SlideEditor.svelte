<script lang="ts">
	import { limits } from '$lib/limits';
	import MediaChooser from '$lib/media/MediaChooser.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import {
		type AnswerList,
		addAnswer,
		answerList,
		removeAnswer
	} from '$lib/question-types/editor/answerList';
	import { appear, glide, vanish } from '$lib/question-types/editor/motion';
	import SlideEditorLayout from '$lib/question-types/editor/SlideEditorLayout.svelte';
	import { answersAlike } from '$lib/question-types/type-answer/shared';
	import type { TypeAnswer } from '$lib/types';
	import { newId, typeable } from '$lib/typing';
	import IconButton from '$lib/ui/IconButton.svelte';
	import QuietButton from '$lib/ui/QuietButton.svelte';
	import Textarea from '$lib/ui/Textarea.svelte';
	import Add from '~icons/material-symbols/add';
	import DeleteOutline from '~icons/material-symbols/delete-outline';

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
					<DeleteOutline height="1.5em" />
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
		<p class="alike" class:kept={slide.answers.length > 1} role="status">
			{#if alike}{m.answers_alike({ first: alike[0], second: alike[1] })}{/if}
		</p>
	</div>
</SlideEditorLayout>

<style>
	.answers {
		position: relative;
		isolation: isolate;
		display: flex;
		flex-direction: column;
		/* Room for the names on the fields' borders */
		gap: 0.7em;
		width: min(100%, 24em);
		--field-weight: normal;
	}

	.answer-row {
		position: relative;
		display: flex;
		gap: 0.2em;
		align-items: center;

		& > :global(:first-child) {
			flex: 1;
			/* A long word breaks rather than widening the page. */
			min-width: 0;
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
		position: relative;
	}

	.answer-row > :global(button:last-child)::after {
		content: '';
		position: absolute;
		inset: -0.5em -0.3em;
	}
</style>
