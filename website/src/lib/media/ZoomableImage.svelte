<script lang="ts">
	import { tick } from 'svelte';
	import { enlarge, putBack } from '$lib/animation/enlarge';
	import * as m from '$lib/paraglide/messages.js';
	import type { Media } from '$lib/types';
	import Close from '~icons/ui/close';
	import { getImageInfo } from './imageInfo';
	import MediaDisplay from './MediaDisplay.svelte';
	import MediaFallback from './MediaFallback.svelte';

	let {
		media,
		hug = false
	}: {
		media: Media;
		/**
		 * Size to the image's own shape at full width instead of filling the parent; the parent
		 * then sets limits with min-height and max-height.
		 */
		hug?: boolean;
	} = $props();

	let info = $derived(getImageInfo(media));

	let dialogElement = $state<HTMLDialogElement>();

	/** Whether to have the picture in the viewer: not before, when it might not load yet. */
	let opened = $state(false);

	/** While the picture is enlarged it isn't also in its place. */
	let away = $state(false);

	let thumb = $state<HTMLButtonElement>();
	let large = $state<HTMLImageElement>();
	const small = () => thumb?.querySelector('img');

	async function open() {
		opened = true;
		dialogElement?.showModal();
		await tick();
		if (!large) return;
		if (!large.complete) {
			// Not from its place then: the viewer has been open for a while
			large.addEventListener('load', () => large && enlarge(large, undefined), { once: true });
			return;
		}
		enlarge(large, small());
		away = true;
	}

	async function onclose() {
		if (CSS.supports('overlay', 'auto')) await putBack(large, small());
		// Opened again meanwhile
		if (!dialogElement?.open) away = false;
	}
</script>

{#if info}
	<button
		type="button"
		class={['thumb', { hug, away }]}
		bind:this={thumb}
		title={m.enlarge_image()}
		onclick={open}
	>
		<MediaDisplay {media} fit="contain" />
	</button>

	<!-- The viewer covers the whole screen, so there is no "outside" for closedby to catch:
	     taps on the dark surround (the dialog itself, not the image) close it instead. The
	     image itself stays put so pinch-zooming it doesn't dismiss the viewer. -->
	<dialog
		bind:this={dialogElement}
		class="viewer"
		aria-label={info.alt || m.enlarge_image()}
		closedby="any"
		{onclose}
		onclick={(e) => {
			if (e.target === dialogElement) dialogElement.close();
		}}
	>
		{#if opened}
			<img bind:this={large} class="full" alt={info.alt} src={info.src} />
		{/if}
		<button
			type="button"
			class="close"
			title={m.close()}
			aria-label={m.close()}
			onclick={() => dialogElement?.close()}
		>
			<Close height="1em" width="1em" aria-hidden="true" />
		</button>
	</dialog>
{:else}
	<MediaFallback />
{/if}

<style>
	.thumb {
		appearance: none;
		border: none;
		background: none;
		font: inherit;
		color: inherit;
		padding: 0;
		height: 100%;
		width: 100%;
		display: flex;
		cursor: zoom-in;
	}

	/* Out of flow by default, so the image never props its box open: the parent can shrink
	   the box under pressure and the image shrinks with it. */
	.thumb:not(.hug) {
		position: relative;
	}

	.thumb:not(.hug) > :global(*) {
		position: absolute;
		inset: 0;
	}

	/* There is nothing to enlarge while the picture is missing. */
	.thumb:has(:global(.missing)) {
		align-items: center;
		justify-content: center;
		pointer-events: none;
	}

	.thumb.away > :global(*) {
		visibility: hidden;
	}

	.viewer {
		position: fixed;
		inset: 0;
		overflow: hidden;
		border: none;
		padding: var(--safe);
		margin: 0;
		width: 100vw;
		height: 100dvh;
		max-width: none;
		max-height: none;
		box-sizing: border-box;
		background: rgba(0, 0, 0, 0);
		pointer-events: none;
	}

	.viewer[open] {
		display: flex;
		background: rgba(0, 0, 0, 0.9);
		pointer-events: auto;
		transition: background-color var(--appear) var(--ease-out);
	}

	.close {
		opacity: 0;
	}

	.close:dir(rtl) {
		right: auto;
		left: calc(var(--safe-left) + 0.5em);
	}

	.viewer[open] .close {
		opacity: 1;
		transition: opacity var(--appear) var(--ease-out);
	}

	@starting-style {
		.viewer[open] {
			background: rgba(0, 0, 0, 0);
		}

		.viewer[open] .close {
			opacity: 0;
		}
	}

	/* Around while the picture goes back to its place. Browsers that can't keep a closing
	   dialog on top close it at once. */
	@supports (overlay: auto) {
		.viewer:not([open]) {
			transition:
				background-color 200ms var(--ease-out),
				overlay 200ms allow-discrete,
				display 200ms allow-discrete;
		}
	}

	.viewer::backdrop {
		background: none;
	}

	.full {
		margin: auto;
		max-width: 100%;
		max-height: 100%;
		object-fit: contain;
	}

	.close {
		position: absolute;
		top: calc(var(--safe-top) + 0.5em);
		right: calc(var(--safe-right) + 0.5em);
		appearance: none;
		border: none;
		font: inherit;
		font-size: 1.5em;
		display: flex;
		padding: 0.4em;
		border-radius: 50%;
		background: rgba(0, 0, 0, 0.6);
		color: #ffffff;
		cursor: pointer;
	}

	@media (prefers-reduced-motion: reduce) {
		.viewer:not([open]) {
			transition: none;
		}
	}
</style>
