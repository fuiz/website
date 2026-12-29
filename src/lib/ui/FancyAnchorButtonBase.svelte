<script lang="ts">
	import type { Snippet } from 'svelte';
	import { type Palette, paletteClass } from '$lib/palette';

	let {
		palette,
		href,
		children,
		download
	}: {
		palette?: Palette;
		href: string;
		children?: Snippet;
		download?: unknown;
	} = $props();
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -->
<a {href} {download} class={['root', paletteClass(palette)]}>
	<div class="back">
		<div class="front">
			{@render children?.()}
		</div>
	</div>
</a>
<!-- eslint-enable svelte/no-navigation-without-resolve -->

<style>
	.root {
		display: flex;
		background: none;
		border: none;
		text-decoration: none;
		box-sizing: border-box;
		padding: 0.3em 0 0 0;
		width: 100%;
		height: fit-content;
		font: inherit;
		outline: none;
	}

	.back {
		background: var(--btn-deep, color-mix(in srgb, var(--primary) 80%, black));
		border-radius: 0.7em;
		transform: translateY(0);
		width: 100%;
		height: 100%;
	}

	.front {
		background: var(--btn-bg, var(--primary));
		border: 0.1em solid var(--btn-deep, color-mix(in srgb, var(--primary) 80%, black));
		border-radius: 0.7em;
		box-sizing: border-box;
		color: var(--btn-fg, #ffffff);
		width: 100%;
		height: 100%;
		transform: translateY(-0.15em);
		transition: transform var(--quick) var(--ease-out);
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
