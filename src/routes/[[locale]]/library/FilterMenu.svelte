<script lang="ts">
	import type { Snippet } from 'svelte';
	import ExpandMore from '~icons/ui/chevron-down';

	/** A filter button above the library results that opens its options below it */
	let {
		id,
		name,
		label,
		active = false,
		onclose,
		children
	}: {
		id: string;
		/** What the filter is about, for screen readers: the label can be just the picked value */
		name: string;
		label: string;
		/** The filter narrows the results */
		active?: boolean;
		onclose?: () => void;
		children: Snippet;
	} = $props();
</script>

<button
	type="button"
	class={['pill', { active }]}
	popovertarget={id}
	aria-label={label.startsWith(name) ? undefined : `${name}: ${label}`}
	style:anchor-name="--{id}"
>
	<span class="label">{label}</span>
	<ExpandMore height="1.1em" width="1.1em" />
</button>

<div
	{id}
	popover="auto"
	class="menu"
	style:position-anchor="--{id}"
	role="group"
	aria-label={name}
	ontoggle={(event) => {
		if (event.newState === 'closed') onclose?.();
	}}
>
	{@render children()}
</div>

<style>
	.pill {
		appearance: none;
		font: inherit;
		color: inherit;
		display: inline-flex;
		align-items: center;
		gap: 0.2em;
		max-width: min(16em, 100vw - var(--safe-x) - 2.5em);
		padding-block: 0.35em;
		padding-inline: 0.8em 0.5em;
		border: 1px solid var(--outline);
		border-radius: 0.7em;
		background: none;
		cursor: pointer;
		transition: background-color var(--quick) var(--ease-out);
	}

	.pill > :global(svg) {
		flex-shrink: 0;
	}

	.pill:where(:hover, :focus-visible) {
		background: var(--hover);
	}

	.pill.active {
		border-color: transparent;
		background: var(--secondary-container);
		color: var(--on-secondary-container);
	}

	.label {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.menu {
		position: fixed;
		position-area: bottom span-right;
		position-try-fallbacks: flip-inline, flip-block, flip-block flip-inline;
		inset: unset;
		margin: 0.3em 0;
		padding: 0.6em;
		width: max-content;
		max-width: min(26em, calc(100vw - var(--safe-x) - 2em));
		/* All of it on the screen: no taller than the room there, on the side with more of it */
		position-try-order: most-height;
		max-height: min(24em, 100% - 0.6em);
		overflow-y: auto;
		box-sizing: border-box;
		/* The page's own cream, so the lavender selected chips and the chip
		   outlines sit on the same ground as the rest of the page. */
		background: var(--surface);
		border: 1px solid color-mix(in srgb, var(--on-surface) 12%, transparent);
		border-radius: 0.7em;
		color: inherit;
		box-shadow:
			0 1px 3px color-mix(in srgb, var(--shadow-color) 12%, transparent),
			0 8px 24px color-mix(in srgb, var(--shadow-color) 24%, transparent);
	}

	.menu:dir(rtl) {
		position-area: bottom span-left;
	}

	/* Neither side of the button has room for it on a phone, so it goes as far to one side as
	   it must, but not up to the edge of the screen. */
	@media (max-width: 30em) {
		.menu,
		.menu:dir(rtl) {
			position-area: bottom span-all;
			position-try-fallbacks: flip-block;
			inset-inline: 0.5em;
		}
	}
</style>
