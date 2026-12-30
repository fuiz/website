<script lang="ts">
	import Marked from '$lib/text/Marked.svelte';
	import { oneLineField } from './oneLineField';

	let {
		value = $bindable(),
		placeholder,
		label = undefined,
		centered = true,
		lightText = false,
		padding = '5px',
		maxLength = undefined,
		maxBytes = undefined,
		rich = undefined
	}: {
		value: string;
		placeholder: string;
		/** Its name for screen readers, to tell it from others with the same placeholder */
		label?: string;
		/** Otherwise it starts on the same side as the page around it. */
		centered?: boolean;
		lightText?: boolean;
		padding?: string;
		maxLength?: number;
		/** The most the game server takes, where it counts bytes: Arabic has two to a letter. */
		maxBytes?: number;
		/** Whether it can have bold, code and maths in it. */
		rich?: 'line' | undefined;
	} = $props();

	let placeholderColor = $derived(
		lightText ? 'rgb(255 255 255 / 0.75)' : 'color-mix(in srgb, currentColor 65%, transparent)'
	);

	let editableElement = $state<HTMLTextAreaElement>();

	$effect(() => {
		void value;
		// `field-sizing` in the styles does this wherever it exists.
		if (!editableElement || CSS.supports('field-sizing', 'content')) return;
		// A scroll bar would take some of the width while it is measured
		editableElement.style.overflow = 'hidden';
		editableElement.style.height = '0';
		editableElement.style.height = (editableElement.scrollHeight + 4).toString() + 'px';
	});
</script>

{#snippet field()}
<textarea
	bind:this={editableElement}
	data-rich={rich}
	{@attach oneLineField((text) => (value = text), maxBytes)}
	{value}
	class={['root', { centered }]}
	dir="auto"
	style:--pad={padding}
	style:--placeholder-color={placeholderColor}
	{placeholder}
	aria-label={label}
	rows="1"
	maxlength={maxLength}
></textarea>
{/snippet}

{#if rich}
	<Marked text={value} {padding}>{@render field()}</Marked>
{:else}
	{@render field()}
{/if}

<style>
	.root {
		background: none;
		color: inherit;
		display: flex;
		font: inherit;
		width: 100%;
		/* As tall as its text, also once the font has loaded or the width has changed. */
		field-sizing: content;
		padding: var(--pad);
		box-sizing: border-box;
		word-wrap: anywhere;
		border: none;
		resize: none;
		margin: 0;
		outline: none;
	}

	/* What it's written on has the colour, so the ring takes the text's. */
	.root:focus-visible {
		border-radius: 0.3em;
		box-shadow: 0 0 0 2px color-mix(in srgb, currentColor 65%, transparent);
	}

	.centered {
		text-align: center;
	}

	.root::placeholder {
		color: var(--placeholder-color);
	}
</style>
