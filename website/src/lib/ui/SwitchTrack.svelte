<script lang="ts">
	import type { Component } from 'svelte';

	/**
	 * The track and handle of a Material 3 switch, on its own. {@link Switch}
	 * puts a label beside it; used bare, it needs `label` for its name.
	 *
	 * With icons, the handle keeps its selected size in both states, as Material
	 * 3 does for a handle that carries content.
	 */
	let {
		checked = $bindable(),
		disabled = false,
		label = undefined,
		labelledby = undefined,
		onIcon = undefined,
		offIcon = undefined,
		onchange
	}: {
		checked: boolean;
		disabled?: boolean;
		/** Accessible name and tooltip, when nothing visible names the switch. */
		label?: string;
		/** Id of the element that names the switch. */
		labelledby?: string;
		/** Shown in the handle while on. */
		onIcon?: Component;
		/** Shown in the handle while off. */
		offIcon?: Component;
		onchange?: (checked: boolean) => void;
	} = $props();

	let Icon = $derived(checked ? onIcon : offIcon);
</script>

<button
	type="button"
	role="switch"
	class={['track', { 'with-icons': onIcon !== undefined || offIcon !== undefined }]}
	data-on={checked}
	aria-checked={checked}
	aria-label={label}
	aria-labelledby={labelledby}
	title={label}
	{disabled}
	onclick={() => {
		checked = !checked;
		onchange?.(checked);
	}}
>
	<span class="handle-container">
		<span class="handle">
			{#if Icon}
				<Icon height="0.7em" width="0.7em" />
			{/if}
		</span>
	</span>
</button>

<style>
	.track {
		--slide: 200ms;
		appearance: none;
		font: inherit;
		color: inherit;
		margin: 0;
		padding: 0;
		cursor: pointer;
		display: inline-flex;
		flex-shrink: 0;
		align-items: center;
		justify-content: center;
		width: 2.5em;
		height: 1.4em;
		border: 0.1em solid var(--outline);
		border-radius: 999px;
		background: var(--surface-container-high);
		box-sizing: border-box;
		transition:
			background-color var(--quick) var(--ease-out),
			border-color var(--quick) var(--ease-out);
	}
	.track[data-on='true'] {
		background: var(--primary);
		border-color: transparent;
	}
	.track:disabled {
		cursor: default;
		opacity: 0.5;
	}
	.track:focus-visible {
		outline: 2px solid var(--primary-ink);
		outline-offset: 2px;
	}

	.handle-container {
		display: flex;
		align-items: center;
		justify-content: center;
		--side: -1;
		transform: translateX(calc(var(--side) * 0.55em));
		transition: transform var(--slide) var(--ease-out);
	}
	.track[data-on='true'] .handle-container {
		--side: 1;
	}
	.handle-container:dir(rtl) {
		--side: 1;
	}
	.track[data-on='true'] .handle-container:dir(rtl) {
		--side: -1;
	}

	.handle {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 1.1em;
		height: 1.1em;
		transform: scale(calc(0.7 / 1.1));
		border-radius: 999px;
		background: var(--on-surface-variant);
		color: var(--surface-container-high);
		transition:
			transform var(--slide) var(--ease-out),
			background-color var(--quick) var(--ease-out),
			color var(--quick) var(--ease-out);
	}
	.track[data-on='true'] .handle,
	.track.with-icons .handle {
		transform: none;
	}
	/* The icon takes the track's color, not Material's on-primary-container:
	   here the handle is always white, and that pairing loses contrast. */
	.track[data-on='true'] .handle {
		background: var(--on-primary);
		color: var(--primary);
	}
	.track:active:not(:disabled) .handle {
		transform: scale(calc(1.3 / 1.1));
		transition-duration: 60ms;
	}

	@media (prefers-reduced-motion: reduce) {
		.track {
			--slide: 0ms;
		}
	}

	/* Forced colors would drop every fill, and with them the difference between on and off. */
	@media (forced-colors: active) {
		.track,
		.handle {
			forced-color-adjust: none;
		}

		.track {
			background: ButtonFace;
			border-color: ButtonText;
		}

		.handle {
			background: ButtonText;
			color: ButtonFace;
		}

		.track[data-on='true'] {
			background: Highlight;
			border-color: Highlight;
		}

		.track[data-on='true'] .handle {
			background: HighlightText;
			color: Highlight;
		}
	}
</style>
