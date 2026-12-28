<script lang="ts">
	let {
		value = $bindable(),
		placeholder,
		centered = true,
		lightText = false,
		padding = '5px',
		maxLength = undefined
	}: {
		value: string;
		placeholder: string;
		/** Otherwise it starts on the same side as the page around it. */
		centered?: boolean;
		lightText?: boolean;
		padding?: string;
		maxLength?: number;
	} = $props();

	let placeholderColor = $derived(
		lightText ? 'rgb(255 255 255 / 0.75)' : 'color-mix(in srgb, currentColor 65%, transparent)'
	);

	let editableElement = $state<HTMLTextAreaElement>();

	$effect(() => {
		// `field-sizing` in the styles does this wherever it exists.
		if (!editableElement || CSS.supports('field-sizing', 'content')) return;
		editableElement.style.height = '0';
		editableElement.style.height = (editableElement.scrollHeight + 4).toString() + 'px';
	});

	const onInput: import('svelte/elements').FormEventHandler<HTMLTextAreaElement> = (e) => {
		/* @ts-expect-error target will be HTMLTextAreaElement, the type system doesn't know */
		const target: HTMLTextAreaElement | null = e?.target ?? null;
		const inputtedValue = target?.value;
		value = inputtedValue?.replaceAll('\n', '').replaceAll('\r', '') ?? value;
	};
</script>

<textarea
	bind:this={editableElement}
	{value}
	oninput={onInput}
	class={['root', { centered }]}
	dir="auto"
	style:--pad={padding}
	style:--placeholder-color={placeholderColor}
	{placeholder}
	rows="1"
	maxlength={maxLength}
></textarea>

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
