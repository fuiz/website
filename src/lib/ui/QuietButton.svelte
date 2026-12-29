<script lang="ts">
	import type { Snippet } from 'svelte';

	/** A button for actions that support the main one: outlined and flat, where FancyButton is raised. */
	let {
		children,
		disabled = false,
		done = false,
		onclick
	}: {
		children: Snippet;
		disabled?: boolean;
		/** Nothing is left for it to do. It keeps the keyboard's focus, which a disabled one drops. */
		done?: boolean;
		onclick?: () => void;
	} = $props();
</script>

<button
	type="button"
	{disabled}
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
		padding: 5px 0.9em;
		border: 1px solid var(--outline);
		border-bottom-width: calc(1px + 0.15em);
		border-radius: 0.7em;
		background: var(--surface);
		color: inherit;
		font: inherit;
		font-weight: 500;
		cursor: pointer;
		transition: opacity var(--quick) var(--ease-out);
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
