<script lang="ts">
	import type { Snippet } from 'svelte';

	/** A button for actions that support the main one: a soft fill, where FancyButton is raised and a text box is white with an outline. */
	let {
		children,
		type = 'button',
		disabled = false,
		done = false,
		popovertarget,
		onclick
	}: {
		children: Snippet;
		type?: 'button' | 'submit';
		disabled?: boolean;
		/** Nothing is left for it to do. It keeps the keyboard's focus, which a disabled one drops. */
		done?: boolean;
		/** The id of the menu it opens */
		popovertarget?: string;
		onclick?: () => void;
	} = $props();
</script>

<button
	{type}
	{disabled}
	{popovertarget}
	aria-disabled={done || undefined}
	onclick={() => {
		if (!done) onclick?.();
	}}
>
	{@render children()}
</button>

<style>
	button {
		appearance: none;
		box-sizing: border-box;
		width: 100%;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.35em;
		/* A thinner version of FancyButton's raised edge, and the same inset at the top,
		   so the two line up side by side with the label centred in both. */
		margin: 0.15em 0 0;
		padding: 6px 0.9em calc(6px + 0.15em);
		border: 0;
		/* Not a border, which would end halfway around the corners */
		box-shadow: inset 0 -0.15em color-mix(in srgb, var(--on-surface) 22%, transparent);
		border-radius: 0.7em;
		background-color: var(--surface-container-high);
		color: inherit;
		font: inherit;
		font-weight: 500;
		cursor: pointer;
		transition: opacity var(--quick) var(--ease-out);
	}

	/* Where fills and shadows are dropped */
	@media (forced-colors: active) {
		button {
			border: 1px solid;
		}
	}

	button > :global(svg) {
		flex-shrink: 0;
	}

	button:hover:not(:disabled, [aria-disabled]) {
		background-image: linear-gradient(var(--hover), var(--hover));
	}

	button:active:not(:disabled, [aria-disabled]) {
		background-image: linear-gradient(var(--pressed), var(--pressed));
	}

	button:focus-visible {
		outline: 3px solid var(--on-surface);
		outline-offset: 2px;
	}

	button:disabled,
	button[aria-disabled] {
		opacity: 0.5;
		cursor: default;
	}
</style>
