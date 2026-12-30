<script lang="ts">
	import { composes } from '$lib/typing';
	import { oneLineField } from './oneLineField';

	let {
		id,
		placeholder,
		required,
		disabled,
		value = $bindable(),
		maxHeight = 'none',
		maxLength = undefined,
		maxBytes = undefined,
		submitOnEnter = false,
		centered = false
	}: {
		id: string;
		placeholder: string;
		required: boolean;
		disabled: boolean;
		value?: string;
		/** Past this it scrolls; otherwise it grows with its text. */
		maxHeight?: string;
		maxLength?: number;
		/** The most the game server takes, where it counts bytes: Arabic has two to a letter. */
		maxBytes?: number;
		/** Whether Enter sends the form, as it does in a one-line field. */
		submitOnEnter?: boolean;
		centered?: boolean;
	} = $props();

	let editableElement = $state<HTMLTextAreaElement>();

	$effect(() => {
		void value;
		// `field-sizing` in the styles does this wherever it exists.
		if (!editableElement || CSS.supports('field-sizing', 'content')) return;
		editableElement.style.height = '0';
		editableElement.style.height = (editableElement.scrollHeight + 4).toString() + 'px';
	});

	function onKeydown(event: KeyboardEvent) {
		if (!submitOnEnter || event.key !== 'Enter' || composes(event)) return;
		event.preventDefault();
		editableElement?.form?.requestSubmit();
	}
</script>

<label class="sr-only" for={id}>{placeholder}</label>
<textarea
	class={['text-box', { centered }]}
	style:--max-h={maxHeight}
	bind:this={editableElement}
	{@attach oneLineField((text) => (value = text), maxBytes)}
	{id}
	name={id}
	dir="auto"
	rows="1"
	{required}
	{disabled}
	onkeydown={onKeydown}
	enterkeyhint={submitOnEnter ? 'send' : undefined}
	{value}
	{placeholder}
	maxlength={maxLength}
></textarea>

<style>
	textarea {
		display: block;
		width: 100%;
		max-height: var(--max-h);
		padding: 0.35em 0.7em;
		font: inherit;
		font-weight: var(--field-weight, bold);
		resize: none;
		overflow-wrap: anywhere;
		/* As tall as its text, also once the font has loaded or the width has changed. */
		field-sizing: content;
	}

	textarea::placeholder {
		font-weight: normal;
	}

	.centered {
		text-align: center;
	}
</style>
