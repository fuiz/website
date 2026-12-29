<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		children,
		alt,
		label = undefined,
		tabindex = undefined,
		disabled = false,
		padding = '0',
		onclick,
		onmouseover,
		onmouseenter,
		onfocus,
		popovertarget
	}: {
		children: Snippet;
		alt: string;
		/** Its name for screen readers, where `alt` alone doesn't say what it is about */
		label?: string;
		tabindex?: number;
		disabled?: boolean;
		padding?: string;
		onclick?: () => void;
		onmouseover?: () => void;
		onmouseenter?: () => void;
		onfocus?: () => void;
		popovertarget?: string;
	} = $props();
</script>

<button
	type="button"
	style:--pad={padding}
	{popovertarget}
	{disabled}
	{onclick}
	{onmouseover}
	{onmouseenter}
	{onfocus}
	{tabindex}
	title={alt}
	aria-label={label}
>
	{@render children()}
</button>

<style>
	button {
		background: none;
		border-radius: 4px;
		font: inherit;
		display: flex;
		align-items: center;
		aspect-ratio: 1;
		appearance: none;
		box-sizing: border-box;
		border: none;
		color: inherit;
		/* A container can give all its icon buttons more room to be tapped. */
		padding: var(--icon-pad, var(--pad));
		cursor: pointer;
	}

	button:disabled {
		cursor: default;
		opacity: 0.35;
	}

	button:where(:global(:hover:not(:disabled))) {
		background: var(--hover);
	}

	button:focus-visible {
		outline: 2px solid var(--icon-ring, var(--primary-ink));
		outline-offset: 2px;
	}
</style>
