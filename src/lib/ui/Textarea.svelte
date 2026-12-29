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
		submitOnEnter = false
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

<div>
	<textarea
		style:--max-h={maxHeight}
		bind:this={editableElement}
		{@attach oneLineField((text) => (value = text), maxBytes)}
		{id}
		name={id}
		dir="auto"
		{required}
		{disabled}
		onkeydown={onKeydown}
		enterkeyhint={submitOnEnter ? 'send' : undefined}
		{value}
		placeholder=""
		maxlength={maxLength}
	></textarea>
	<label for={id}>{placeholder}</label>
</div>

<style>
	div {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: center;
	}

	label {
		text-align: center;
		color: color-mix(in srgb, currentColor 68%, transparent);
		padding: 0 8px;
		position: absolute;
		pointer-events: none;
		border-radius: 5px 5px 0 0;
		top: 50%;
		transform: translateY(-50%);
		line-height: 1em;
		transform-origin: top;
		transition:
			top var(--quick) var(--ease-out),
			transform var(--quick) var(--ease-out);
	}

	textarea:where(:global(:not(:placeholder-shown), :focus, :active)) + label {
		top: 0;
		/* Covers the border behind the label, so it has to match what the field sits on.
		   A parent on a different surface sets `--label-bg`. */
		background: var(--label-bg, var(--surface));
		/* One transform rather than `scale` plus `transform`: the production CSS minifier
		   drops a separate `scale` next to a `transform`. */
		transform: scale(0.75) translateY(-50%);
	}

	textarea:focus + label {
		color: var(--primary-ink);
	}

	textarea {
		background: none;
		font: inherit;
		font-weight: var(--field-weight, bold);
		border: 1px solid var(--outline);
		border-radius: 0.7em;
		width: 100%;
		max-height: var(--max-h);
		color: inherit;
		box-sizing: border-box;
		text-align: center;
		padding: 8px 5px;
		resize: none;
		overflow-wrap: anywhere;
		/* As tall as its text, also once the font has loaded or the width has changed. */
		field-sizing: content;
		transition: border-color var(--quick) var(--ease-out);
	}

	textarea:focus {
		outline: none;
		border-color: var(--primary);
	}

	textarea:disabled {
		border-style: dashed;
		background: var(--surface-container-low);
		color: var(--on-surface-variant);
		cursor: not-allowed;
	}
</style>
