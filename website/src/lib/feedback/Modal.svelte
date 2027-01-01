<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		children,
		width = 'min(36ch, calc(100vw - var(--safe-x) - 2em))',
		labelledby = undefined,
		label = undefined,
		onclose
	}: {
		children: Snippet;
		/** CSS width for the dialog. Wide content (a picker grid, say) can ask
		 *  for more room than the default single-column reading width. */
		width?: string;
		/** Id of the heading that names it */
		labelledby?: string;
		/** Its name, where no heading says it */
		label?: string;
		onclose?: () => void;
	} = $props();

	let dialogElement = $state<HTMLDialogElement>();

	export function open() {
		dialogElement?.showModal();
	}

	export function close() {
		dialogElement?.close();
	}

	/** Whether the press being made started beside the dialog */
	let beside = false;

	function isBeside({ clientX, clientY }: MouseEvent) {
		const box = dialogElement?.getBoundingClientRect();
		if (!box || !dialogElement?.open) return false;
		return clientX < box.left || clientX > box.right || clientY < box.top || clientY > box.bottom;
	}

	function onpointerdown(event: PointerEvent) {
		beside = event.target === dialogElement && isBeside(event);
	}

	/** Pressing beside the dialog closes it, also where `closedby` isn't known, as in Safari. */
	function onclick(event: MouseEvent) {
		if ('closedBy' in HTMLDialogElement.prototype) return;
		if (beside && event.target === dialogElement && isBeside(event)) close();
	}
</script>

<svelte:window {onpointerdown} />

<dialog
	bind:this={dialogElement}
	closedby="any"
	style:--modal-width={width}
	aria-labelledby={labelledby}
	aria-label={label}
	{onclose}
	{onclick}
>
	{@render children()}
</dialog>

<style>
	dialog {
		opacity: 0;
		pointer-events: none;
		/* Said here too, as only an open dialog is fixed in some browsers: one that is closing
		   would jump. */
		position: fixed;
		inset: var(--safe);
		height: fit-content;
		/* The fill and shadow set the dialog apart. The transparent border only shows up
		   in forced-colors mode, which drops backgrounds and would otherwise leave the
		   dialog without an edge. */
		border: 1px solid transparent;
		border-radius: 0.7em;
		/* More above and below than beside: lines of text leave room at the sides by themselves */
		padding: var(--modal-padding, 1.5em 1.2em);
		margin: auto;
		width: var(--modal-width);
		max-height: calc(100dvh - var(--safe-y) - 2em);
		/* Tall content (the slide picker) scrolls inside the dialog rather than
		   spilling past it. */
		overflow-y: auto;
		box-sizing: border-box;
		background: var(--surface-container);
		/* Not inherited: a right answer turns the text around it white. */
		color: var(--on-surface);
		box-shadow:
			0 1px 3px color-mix(in srgb, var(--shadow-color) 12%, transparent),
			0 8px 24px color-mix(in srgb, var(--shadow-color) 24%, transparent);
	}

	dialog[open] {
		opacity: 1;
		pointer-events: auto;
		transition:
			/* Soon solid, or its words mix with those under it */
			opacity 100ms linear,
			scale var(--appear) var(--ease-out);
	}

	dialog::backdrop {
		background-color: rgba(0, 0, 0, 0.5);
		opacity: 0;
		pointer-events: none;
	}

	dialog[open]::backdrop {
		opacity: 1;
		pointer-events: auto;
		transition: opacity var(--appear) var(--ease-out);
	}

	@starting-style {
		dialog[open],
		dialog[open]::backdrop {
			opacity: 0;
		}
	}

	/* Elsewhere it would fall behind the page while closing, so there it closes at once. */
	@supports (overlay: auto) {
		dialog:not([open]) {
			transition:
				opacity var(--leave) var(--ease-out),
				scale var(--leave) var(--ease-out),
				overlay var(--leave) allow-discrete,
				display var(--leave) allow-discrete;
		}

		dialog:not([open])::backdrop {
			transition:
				opacity var(--leave) var(--ease-out),
				overlay var(--leave) allow-discrete,
				display var(--leave) allow-discrete;
		}
	}

	@media (prefers-reduced-motion: no-preference) {
		dialog:not([open]) {
			scale: 0.97;
		}

		@starting-style {
			dialog[open] {
				scale: 0.95;
			}
		}
	}
</style>
