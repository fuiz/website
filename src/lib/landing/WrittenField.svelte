<script lang="ts">
	import { oneLineField } from '$lib/ui/oneLineField';

	/**
	 * Text on the page that can be written over, as wide and as tall as what is in it. A hidden
	 * copy of the text gives it its size, which works in every browser and before any script.
	 */
	let {
		value,
		label,
		placeholder,
		example = '',
		roomFor,
		maxLength,
		caret = false,
		oninput
	}: {
		value: string;
		label: string;
		placeholder: string;
		/** Selected when gone into, so typing takes its place */
		example?: string;
		/** The letters that fit at full size; longer text is smaller */
		roomFor: number;
		maxLength: number;
		/** Shows a caret until it is gone into, as somewhere to write */
		caret?: boolean;
		oninput: (value: string) => void;
	} = $props();

	let field = $state<HTMLTextAreaElement>();

	/** Just gone into with the example in it. */
	let fresh = false;

	function onfocus() {
		fresh = value !== '' && value === example;
		if (fresh) field?.select();
	}

	/** The press that went into it puts the caret somewhere after that. */
	function onclick() {
		if (fresh && field?.selectionStart === field?.selectionEnd) field?.select();
		fresh = false;
	}

	/** Enter goes on to the next one, as there are no lines to break. */
	function onkeydown(event: KeyboardEvent) {
		if (event.key !== 'Enter' || event.isComposing || !field) return;
		event.preventDefault();
		const all = [...(field.closest('[data-writing]')?.querySelectorAll('textarea') ?? [])];
		all[all.indexOf(field) + 1]?.focus();
	}

	let text = $derived(value || placeholder);
</script>

<!-- Bound, as that keeps what was typed before the page had started -->
<span class="field" style:--scale={Math.max(0.5, Math.min(1, roomFor / [...text].length))}>
	<span class="size" aria-hidden="true">{text}&#8203;</span>
	{#if caret}<span class="caret" aria-hidden="true"></span>{/if}
	<textarea
		bind:this={field}
		{@attach oneLineField(oninput)}
		bind:value={() => value, oninput}
		{placeholder}
		aria-label={label}
		maxlength={maxLength}
		dir="auto"
		rows="1"
		spellcheck="false"
		enterkeyhint="next"
		{onfocus}
		{onclick}
		{onkeydown}
	></textarea>
</span>

<style>
	.field {
		position: relative;
		display: inline-block;
		max-width: 100%;
		font-size: calc(1em * var(--scale));
	}

	/* A little wider than the text, so that it never breaks sooner in the field itself. */
	.size {
		display: block;
		visibility: hidden;
		padding-inline: 0.06em;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}

	textarea {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		margin: 0;
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		letter-spacing: inherit;
		text-align: inherit;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
		overflow: hidden;
		resize: none;
		outline: none;
	}

	textarea::placeholder {
		color: inherit;
		opacity: 0.7;
	}

	.caret {
		position: absolute;
		inset-block: 0.1em;
		inset-inline-start: -0.2em;
		width: 0.09em;
		background: currentColor;
		animation: blink 1.1s steps(1) infinite;
	}

	.field:focus-within .caret {
		display: none;
	}

	@keyframes blink {
		50% {
			opacity: 0;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.caret {
			animation: none;
		}
	}
</style>
