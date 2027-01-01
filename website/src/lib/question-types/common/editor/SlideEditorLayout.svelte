<script lang="ts">
	import { type Snippet } from 'svelte';
	import { on } from 'svelte/events';
	import { page } from '$app/state';
	import ErrorMessage from '$lib/feedback/ErrorMessage.svelte';
	import { setFindPicture } from '$lib/media/findPicture';
	import PictureSearch from '$lib/media/PictureSearch.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import FormatBar from '$lib/text/FormatBar.svelte';
	import { plainText } from '$lib/text/markup';
	import { composes, copiedText, shortcutLetter, splitQuestion } from '$lib/text/typing';
	import { dropEmptyMarks, toggleMark } from '$lib/text/writing';
	import { isWritingLines, LEFT_OUT, pasteAnswers, pasteInstead } from './answerList';
	import { getProblem } from './problem';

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

	let pictureSearch = $state<PictureSearch>();
	setFindPicture(() => (page.data.showPictureSearch ? pictureSearch?.open : undefined));

	/** The short answers there are, which a picture is most likely to be of */
	function suggest(): string[] {
		const fields = editor?.querySelectorAll<HTMLTextAreaElement>(':scope > :not(.header) textarea');
		const words = [...(fields ?? [])].map(({ value }) => plainText(value).trim());
		return [...new Set(words)]
			.filter((text) => /\p{L}{2}/u.test(text) && text.length <= 30)
			.slice(0, 6);
	}

	const currentProblem = getProblem();
	let problem = $derived(currentProblem?.());

	/** The answers there is room for, when more of them were pasted */
	let room = $state<number>();

	const isRich = (target: EventTarget | null) =>
		target instanceof HTMLTextAreaElement && target.dataset.rich !== undefined;

	/** The field that was written in last, where bold, code and maths go */
	let written = $state.raw<HTMLTextAreaElement>();
	const richField = () =>
		written?.isConnected
			? written
			: (editor?.querySelector<HTMLTextAreaElement>('textarea[data-rich]') ?? undefined);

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
		if (isWritingLines(event.target)) return;
		event.preventDefault();
		const fields = ['textarea', 'input:not([type=checkbox])'].map((field) =>
			editor?.querySelector<HTMLElement>(`:scope > :not(.header) ${field}`)
		);
		(fields[0] ?? fields[1])?.focus();
	}
</script>

<!-- Only listens to the fields inside -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
	class="editor"
	data-question
	bind:this={editor}
	role="group"
	oninput={() => (room = undefined)}
	onfocusin={({ target }) => {
		if (isRich(target)) written = target as HTMLTextAreaElement;
	}}
	onfocusout={({ target }) => {
		if (isRich(target)) dropEmptyMarks(target as HTMLTextAreaElement);
	}}
	onkeydown={(event) => {
		if (!(event.ctrlKey || event.metaKey) || event.altKey || !isRich(event.target)) return;
		if (shortcutLetter(event) !== 'b') return;
		event.preventDefault();
		toggleMark(event.target as HTMLTextAreaElement, '**');
	}}
	{@attach (element) =>
		on(element, LEFT_OUT, (event) => {
			if (event instanceof CustomEvent) room = event.detail;
		})}
>
	<div class="header">
		<div class="format"><FormatBar field={richField} /></div>
		<!-- Only listens to the field inside -->
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div class="title-cell" {onkeydown} {onpaste}>{@render title?.()}</div>
		{#if problem?.inTitle}
			<div data-problem tabindex="-1"><ErrorMessage errorMessage={problem.text} /></div>
		{/if}
		{#if media}<div class="media-cell">{@render media()}</div>{/if}
	</div>
	{@render children?.()}
	{#if problem && !problem.inTitle}
		<div class="problem" data-problem tabindex="-1"><ErrorMessage errorMessage={problem.text} /></div>
	{/if}
	<p class="room" role="status">
		{#if room !== undefined}{m.answers_left_out({ count: room })}{/if}
	</p>
</div>

{#if page.data.showPictureSearch}<PictureSearch bind:this={pictureSearch} {suggest} />{/if}

<style>
	/* One column from the top down. Room to spare is below it, where nothing is torn apart by
	   it, and the question stays where it is while answers come and go. */
	.editor {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.6em;
		padding: 0.6em 0.4em 0.4em;
	}

	.editor > :global(*) {
		width: 100%;
		max-width: 36em;
	}

	/* On a large screen it is larger, and starts lower */
	@media (min-width: 901px) {
		.editor {
			gap: 0.8em;
			padding: clamp(0.6em, 14dvh - 4.75rem, 9dvh) 0.8em 1em;
			font-size: clamp(1em, min(1.25vw, 2.2dvh), 1.3em);
		}
	}

	[data-problem]:focus {
		outline: none;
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
		gap: inherit;
	}

	/* A large screen has the height for a picture worth looking at. */
	@media (min-width: 901px) {
		.header {
			--image-max-height: 36dvh;
		}
	}

	/* Close to the question, and out of the way of it */
	.format {
		margin-block: -0.35em;
	}

	.title-cell {
		text-align: center;
	}

	.media-cell {
		display: flex;
		justify-content: center;
	}
</style>
