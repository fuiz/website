<script lang="ts">
	import type { Snippet } from 'svelte';
	import { type Palette, paletteClass } from '$lib/palette';

	let {
		palette,
		href,
		children,
		download,
		onclick
	}: {
		palette?: Palette;
		href: string;
		children?: Snippet;
		download?: unknown;
		onclick?: (event: MouseEvent) => void;
	} = $props();
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -->
<a {href} {download} {onclick} class={['root', paletteClass(palette)]}>
	<span class="back">
		<span class="front">
			{@render children?.()}
		</span>
	</span>
</a>
<!-- eslint-enable svelte/no-navigation-without-resolve -->

<style>
	.root {
		display: flex;
		background: none;
		border: none;
		text-decoration: none;
		color: inherit;
		box-sizing: border-box;
		padding: 0.3em 0 0 0;
		width: 100%;
		height: fit-content;
		font: inherit;
		outline: none;
	}

	.back {
		display: block;
		background: var(--btn-deep, var(--primary-deep));
		border-radius: 0.7em;
		transform: translateY(0);
		box-sizing: border-box;
		width: 100%;
		height: 100%;
		/* Left showing below the front, also while that is pressed down */
		padding-bottom: var(--btn-lip, 0.1em);
	}

	.front {
		display: block;
		background: var(--btn-bg, var(--primary));
		padding: 0.1em 0.1em calc(0.1em - var(--btn-lip, 0.1em));
		box-shadow: inset 0 0 0 0.1em var(--btn-outline, transparent);
		border-radius: 0.7em;
		box-sizing: border-box;
		color: var(--btn-fg, #ffffff);
		width: 100%;
		height: 100%;
		transform: translateY(-0.15em);
		transition: transform var(--quick) var(--ease-out);
	}

	/* Where fills and shadows are dropped */
	@media (forced-colors: active) {
		.front {
			padding: 0;
			border: 0.1em solid;
		}
	}

	/* Down at once, and back up in its own time */
	.root:active:not(:disabled) .front {
		transform: translateY(0);
		transition-duration: 30ms;
	}

	.root:where(:global(:focus-visible)) .front {
		transform: translateY(-0.3em);
	}

	/* A finger leaves the button it pressed pointed at, and it would stay up */
	@media (hover: hover) {
		.root:where(:global(:hover)) .front {
			transform: translateY(-0.3em);
		}
	}

	.root:focus-visible {
		border-radius: 0.8em;
		outline: 3px solid var(--on-surface);
		outline-offset: 2px;
	}
</style>
