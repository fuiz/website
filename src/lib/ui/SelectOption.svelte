<script lang="ts">
	import type { Snippet } from 'svelte';
	import Check from '~icons/ui/check';

	/** One of the choices in a SelectMenu */
	let {
		selected,
		multiple = false,
		lang,
		onclick,
		children
	}: {
		selected: boolean;
		/** Several can be chosen, each with a tick before it */
		multiple?: boolean;
		/** The language it is written in, when not the page's */
		lang?: string;
		onclick: () => void;
		children: Snippet;
	} = $props();
</script>

<button type="button" class={{ selected, multiple }} aria-pressed={selected} data-option {lang} {onclick}>
	{#if multiple}
		<!-- Its place is kept, so that nothing moves when it comes -->
		<span class="tick">
			{#if selected}<Check height="1em" width="1em" />{/if}
		</span>
	{/if}
	{@render children()}
</button>

<style>
	button {
		appearance: none;
		flex: none;
		display: flex;
		align-items: center;
		gap: 0.5em;
		width: 100%;
		box-sizing: border-box;
		padding: 0.3em 0.55em;
		border: 1px solid transparent;
		border-radius: 0.4em;
		background: none;
		font: inherit;
		line-height: 1.4;
		color: inherit;
		text-align: start;
		cursor: pointer;
		transition: background-color var(--quick) var(--ease-out);
	}

	button:hover {
		background: var(--hover);
	}

	button:focus-visible {
		outline: 2px solid var(--on-surface);
		outline-offset: -2px;
	}

	button.selected {
		background: var(--selected);
		font-weight: 700;
	}

	/* Bold would make its column wider with every pick. The tick says it here. */
	button.multiple {
		font-weight: inherit;
	}

	.tick {
		display: flex;
		flex: none;
		width: 1em;
	}
</style>
