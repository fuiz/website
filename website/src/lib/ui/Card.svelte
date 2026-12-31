<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { ClassValue, HTMLAttributes } from 'svelte/elements';

	/**
	 * A card, raised off the page by a lighter background and a faint shadow.
	 *
	 * Use `level="default"` on a page and `level="high"` inside a dialog or another card,
	 * where it is a flat fill.
	 *
	 * Renders an `<a>` if `href` is set, a `<button>` if `onclick` is set, otherwise a
	 * `<div>`, or the `as` it is given.
	 *
	 * To style the card itself (size, flex direction, font size), pass a `class` and
	 * target it with `:global()` from the parent. Set `--card-bg` to change the
	 * background color and `--card-radius` to change the corner radius.
	 */
	let {
		children,
		href,
		onclick,
		level = 'default',
		selected,
		padding = '0.7em 0.8em',
		gap,
		as = 'div',
		class: className,
		...rest
	}: {
		children: Snippet;
		href?: string;
		onclick?: (event: MouseEvent) => void;
		level?: 'low' | 'default' | 'high';
		/** Marks the chosen card of a set. A button card also reports it as pressed. */
		selected?: boolean;
		padding?: string;
		gap?: string;
		/** What it is, when it is neither a link nor a button. */
		as?: 'div' | 'li';
		class?: ClassValue;
	} & Omit<HTMLAttributes<HTMLElement>, 'class' | 'children' | 'onclick'> = $props();

	let base = $derived(
		level === 'default' ? 'var(--surface-raised)' : `var(--surface-container-${level})`
	);

	let classes = $derived(['card', className, { raised: level === 'default', selected }]);
</script>

{#if href !== undefined}
	<!-- Callers hand over an href they have already resolved. -->
	<!-- eslint-disable svelte/no-navigation-without-resolve -->
	<a
		{...rest}
		{href}
		{onclick}
		class={[classes, 'interactive']}
		style:--card-base={base}
		style:padding
		style:gap
	>
		{@render children()}
	</a>
	<!-- eslint-enable svelte/no-navigation-without-resolve -->
{:else if onclick !== undefined}
	<button
		{...rest}
		type="button"
		{onclick}
		aria-pressed={selected}
		class={[classes, 'interactive']}
		style:--card-base={base}
		style:padding
		style:gap
	>
		{@render children()}
	</button>
{:else}
	<svelte:element this={as} {...rest} class={classes} style:--card-base={base} style:padding style:gap>
		{@render children()}
	</svelte:element>
{/if}

<style>
	.card {
		display: flex;
		flex-direction: column;
		box-sizing: border-box;
		min-width: 0;
		margin: 0;
		border: none;
		border-radius: var(--card-radius, 0.7em);
		background: var(--card-bg, var(--card-base));
		overflow: hidden;
		appearance: none;
		color: inherit;
		font: inherit;
		text-align: inherit;
		text-decoration: none;
	}

	.raised {
		--card-hover: var(--raised-hover);
		--surface-container-high: var(--on-raised-fill);
		box-shadow: var(--raised-shadow);
	}

	/* Forced colors drop the fill and shadow, which would leave the card without an edge.
	   Not a transparent border at all times: the fill would show through it around a
	   picture that reaches the edge. */
	@media (forced-colors: active) {
		.card {
			border: 1px solid;
		}
	}

	.interactive {
		cursor: pointer;
		transition: background-color var(--quick) var(--ease-out);
	}

	.interactive:hover {
		background-image: linear-gradient(var(--card-hover, var(--hover)), var(--card-hover, var(--hover)));
	}

	.interactive:focus-visible {
		outline: 2px solid var(--primary-ink);
		outline-offset: 2px;
	}

	.selected,
	.selected:hover {
		background: color-mix(in srgb, var(--primary) 12%, var(--card-bg, var(--card-base)));
		outline: 2px solid var(--primary);
	}
</style>
