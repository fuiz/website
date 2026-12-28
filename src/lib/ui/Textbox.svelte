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
		if (!editableElement) return;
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
		height: 100%;
		padding: var(--pad);
		box-sizing: border-box;
		word-wrap: anywhere;
		border: none;
		resize: none;
		margin: 0;
		outline: none;
	}

	.centered {
		text-align: center;
	}

	.root::placeholder {
		color: var(--placeholder-color);
	}
</style>
