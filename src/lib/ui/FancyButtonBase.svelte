<script lang="ts">
	import type { Snippet } from 'svelte';
	import { type Palette, paletteClass } from '$lib/palette';

	let {
		palette,
		disabled = false,
		muted = false,
		interestfor = undefined,
		active = true,
		type = 'button',
		height = undefined,
		pressed = undefined,
		children,
		onclick
	}: {
		palette?: Palette;
		disabled?: boolean;
		/** Looks disabled, for a button that says why when pressed. */
		muted?: boolean;
		/** Id of the popover to show while pointed at */
		interestfor?: string;
		active?: boolean;
		type?: 'button' | 'submit' | 'reset';
		height?: string;
		/** For a button that stays chosen until pressed again. */
		pressed?: boolean;
		children?: Snippet;
		onclick?: () => void;
	} = $props();
</script>

{#snippet body()}
	<span class="back">
		<span class="front">
			{@render children?.()}
		</span>
	</span>
{/snippet}

{#if active}
	<button
		{type}
		class={['root', paletteClass(palette), { disabled: disabled || muted }]}
		style:height={height ?? 'fit-content'}
		disabled={disabled || !active}
		aria-pressed={pressed}
		{interestfor}
		onclick={() => {
			if (onclick) onclick();
		}}
	>
		{@render body()}
	</button>
{:else}
	<div
		class={['root', paletteClass(palette), { disabled }]}
		style:height={height ?? 'fit-content'}
	>
		{@render body()}
	</div>
{/if}

<style>
	.root {
		display: flex;
		background: none;
		border: none;
		color: inherit;
		box-sizing: border-box;
		padding: 0.3em 0 0 0;
		width: 100%;
		font: inherit;
		outline: none;
	}

	.root.disabled {
		--btn-bg: #737373;
		--btn-deep: #636363;
	}

	.back {
		display: block;
		background-color: var(--btn-deep, var(--primary-deep));
		transition: background-color var(--quick) var(--ease-out);
		border-radius: 0.7em;
		transform: translateY(0);
		width: 100%;
		height: 100%;
	}

	.front {
		display: block;
		background-color: var(--btn-bg, var(--primary));
		padding: 0.1em;
		/* Its bottom edge, with the back below it. Not a border, which would end halfway
		   around the corners. */
		box-shadow:
			inset 0 0 0 0.1em var(--btn-outline, transparent),
			inset 0 -0.1em var(--btn-deep, var(--primary-deep));
		border-radius: 0.7em;
		box-sizing: border-box;
		color: var(--btn-fg, #ffffff);
		width: 100%;
		height: 100%;
		transform: translateY(-0.15em);
		transition:
			transform var(--quick) var(--ease-out),
			background-color var(--quick) var(--ease-out),
			box-shadow var(--quick) var(--ease-out);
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

	.root.disabled .front,
	div.root .front {
		transform: translateY(-0.15em);
	}
</style>
