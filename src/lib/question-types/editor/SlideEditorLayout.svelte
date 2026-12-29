<script lang="ts">
	import { getContext, type Snippet } from 'svelte';
	import ErrorMessage from '$lib/feedback/ErrorMessage.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { composes, copiedText, splitQuestion } from '$lib/typing';
	import { LEFT_OUT, pasteAnswers, pasteInstead } from './answerList';
	import { PROBLEM, type Problem } from './problem';

	let {
		media,
		title,
		children
	}: {
		media?: Snippet;
		title?: Snippet;
		children?: Snippet;
	} = $props();

	let editor = $state<HTMLElement>();

	const getProblem = getContext<(() => Problem | undefined) | undefined>(PROBLEM);
	let problem = $derived(getProblem?.());

	/** The answers there is room for, when more of them were pasted */
	let room = $state<number>();

	/** A question copied together with its answers fills in both, while there are none yet. */
	function onpaste(event: ClipboardEvent) {
		const field = event.target;
		if (!editor || !(field instanceof HTMLTextAreaElement)) return;
		const { value, selectionStart, selectionEnd } = field;
		if (value.slice(0, selectionStart) + value.slice(selectionEnd)) return;
		const text = copiedText(event.clipboardData);
		const copied = splitQuestion(text);
		if (!copied || !pasteAnswers(editor, copied.answers)) {
			// Word brings the number of a question along, with a tab
			const plain = text.replace(/^\s*\(?\d{1,3}[.)]\t\s*/, '');
			if (plain !== event.clipboardData?.getData('text/plain')) pasteInstead(event, plain);
			return;
		}
		event.preventDefault();
		field.value = field.maxLength < 0 ? copied.title : copied.title.slice(0, field.maxLength);
		field.dispatchEvent(new Event('input', { bubbles: true }));
	}

	/** From the question on to its first answer. */
	function onkeydown(event: KeyboardEvent) {
		if (event.key !== 'Enter' || composes(event) || event.ctrlKey || event.metaKey) return;
		event.preventDefault();
		const fields = ['textarea', 'input:not([type=checkbox])'].map((field) =>
			editor?.querySelector<HTMLElement>(`:scope > :not(.header) ${field}`)
		);
		(fields[0] ?? fields[1])?.focus();
	}
</script>

<div
	class="editor"
	data-question
	bind:this={editor}
	oninput={() => (room = undefined)}
	{@attach (element) => {
		const leftOut = (event: Event) => {
			if (event instanceof CustomEvent) room = event.detail;
		};
		element.addEventListener(LEFT_OUT, leftOut);
		return () => element.removeEventListener(LEFT_OUT, leftOut);
	}}
>
	<div class="header">
		<!-- Only listens to the field inside -->
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div class="title-cell" {onkeydown} {onpaste}>{@render title?.()}</div>
		{#if problem?.inTitle}
			<div data-problem tabindex="-1"><ErrorMessage errorMessage={problem.text} /></div>
		{/if}
		<div class="media-cell">{@render media?.()}</div>
	</div>
	<div class="problem">
		{#if problem && !problem.inTitle}
			<div data-problem tabindex="-1"><ErrorMessage errorMessage={problem.text} /></div>
		{/if}
	</div>
	{@render children?.()}
	<p class="room" role="status">
		{#if room !== undefined}{m.answers_left_out({ count: room })}{/if}
	</p>
</div>

<style>
	.editor {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 0.6em;
		padding: 0.6em 0.4em 0.4em;
		align-items: center;
		justify-content: space-between;
	}

	[data-problem]:focus {
		outline: none;
	}

	/* In the room above the answers, so that nothing moves as it comes and goes */
	.problem {
		width: 100%;
		margin-top: auto;
	}

	.problem:empty {
		display: none;
	}

	/* It does so with every answer added, until that is written: its room is kept, unless the
	   window is so low that it would have to scroll for that */
	@media (min-width: 901px) and (min-height: 750px) {
		.editor:has(> :global([data-answers])) .problem {
			display: block;
			min-height: 1.85em;
		}
	}

	/* No such room on a phone, where it is the end of the question */
	@media (max-width: 900px) {
		.problem {
			order: 1;
			margin-top: 0;
		}
	}

	.room {
		margin: 0;
		text-align: center;
		font-size: 0.85em;
	}

	.room:empty {
		display: none;
	}

	.header {
		display: flex;
		flex-direction: column;
		gap: 0.5em;
		width: 100%;
		max-width: 32ch;
	}

	/* A large screen has the height for a picture worth looking at. */
	@media (min-width: 900px) and (min-height: 850px) {
		.header {
			max-width: 60dvh;
			--image-max-height: 36dvh;
		}

		.title-cell {
			max-width: 32ch;
			margin-inline: auto;
		}
	}

	.title-cell {
		width: 100%;
		text-align: center;
	}

	.media-cell {
		display: flex;
		justify-content: center;
		width: 100%;
	}
</style>
