<script lang="ts">
	import type { Snippet } from 'svelte';
	import { enlarge, putBack } from '$lib/animation/enlarge';
	import * as m from '$lib/paraglide/messages.js';
	import { qrcodegen } from '$lib/vendor/qrcodegen';

	let {
		url,
		smallSize,
		children
	}: {
		url: string;
		smallSize: string;
		/** Shown under the enlarged code. */
		children?: Snippet;
	} = $props();

	function toSvgString(
		qr: qrcodegen.QrCode,
		border: number,
		lightColor: string,
		darkColor: string
	): string {
		if (border < 0) throw new RangeError('Border must be non-negative');
		const parts: Array<string> = [];
		for (let y = 0; y < qr.size; y++) {
			// Each run of dark squares in one piece, or faint lines show between them
			for (let x = 0; x < qr.size; x++) {
				const from = x;
				while (qr.getModule(x, y)) x++;
				if (x > from) parts.push(`M${from + border},${y + border}h${x - from}v1h${from - x}z`);
			}
		}
		return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">
<svg xmlns="http://www.w3.org/2000/svg" version="1.1" viewBox="0 0 ${qr.size + border * 2} ${qr.size + border * 2}" stroke="none">
	<rect width="100%" height="100%" fill="${lightColor}"/>
	<path d="${parts.join(' ')}" fill="${darkColor}"/>
</svg>
`;
	}

	function svgToDataUri(svg: string): string {
		return `data:image/svg+xml;base64,${btoa(svg)}`;
	}

	let image = $derived(
		svgToDataUri(
			toSvgString(
				qrcodegen.QrCode.encodeText(url, qrcodegen.QrCode.Ecc.MEDIUM),
				4,
				'#ffffff',
				'#000000'
			)
		)
	);

	let dialogElement = $state<HTMLDialogElement>();

	let small = $state<HTMLImageElement>();
	let large = $state<HTMLImageElement>();

	/** While the code is enlarged it isn't also in its place. */
	let away = $state(false);

	function open() {
		dialogElement?.showModal();
		if (large) enlarge(large, small);
		away = true;
	}

	async function onclose() {
		if (CSS.supports('overlay', 'auto')) await putBack(large, small);
		// Opened again meanwhile
		if (!dialogElement?.open) away = false;
	}

	/** Closes it also where `closedby` isn't known, as in Safari. */
	function pressedBeside(event: MouseEvent) {
		if (event.target === dialogElement) dialogElement?.close();
	}
</script>

<button
	type="button"
	class="thumb"
	style:--small-size={smallSize}
	title={m.enlarge_qr_code()}
	aria-haspopup="dialog"
	onclick={open}
>
	<img bind:this={small} class={['thumb-img', { away }]} data-keep="qr" src={image} alt={m.qr_code()} />
</button>

<dialog class="modal" bind:this={dialogElement} closedby="any" aria-label={m.qr_code()} {onclose} onclick={pressedBeside}>
	<button type="button" class="modal-btn" title={m.close()} onclick={() => dialogElement?.close()}>
		<img bind:this={large} class="modal-img" src={image} alt={m.qr_code()} />
		<span class="under">{@render children?.()}</span>
	</button>
</dialog>

<style>
	.thumb {
		font: inherit;
		appearance: none;
		border: none;
		background: none;
		padding: 0;
		display: flex;
		cursor: pointer;
	}

	.thumb-img {
		height: var(--small-size);
		width: var(--small-size);
		image-rendering: pixelated;
		border-radius: 0.2em;
	}

	.away {
		visibility: hidden;
	}

	.modal {
		border: none;
		background: transparent;
		padding: 0;
		max-width: none;
		max-height: none;
		/* As while it is open, so that it stays put while closing. */
		position: fixed;
		inset: var(--safe);
		margin: auto;
		/* The code comes from beside the dialog. */
		overflow: visible;
		pointer-events: none;
	}

	.modal[open] {
		pointer-events: auto;
	}

	.modal-btn {
		appearance: none;
		border: none;
		font: inherit;
		box-sizing: border-box;
		display: block;
		/* The card stays black on white in the dark theme too, as scanners expect. */
		background-color: #ffffff;
		color: #000000;
		border-radius: 5px;
		padding: 0;
		cursor: pointer;
	}

	.modal-img {
		display: block;
		margin: auto;
		/* As wide as an upright phone, which has the height for what is under it. */
		height: min(92vw, 72vh);
		width: auto;
		aspect-ratio: 1;
		image-rendering: pixelated;
		border-radius: 5px;
	}

	.under {
		display: block;
	}

	.modal::backdrop {
		background-color: rgba(0, 0, 0, 0.63);
	}

	.modal[open] :is(.modal-btn, .under),
	.modal[open]::backdrop {
		transition:
			background-color var(--appear) var(--ease-out),
			opacity var(--appear) var(--ease-out);
	}

	@starting-style {
		.modal[open] .modal-btn,
		.modal[open]::backdrop {
			background-color: transparent;
		}

		.modal[open] .under {
			opacity: 0;
		}
	}

	/* Around while the code goes back to its place. Browsers that can't keep a closing dialog
	   on top close it at once. */
	@supports (overlay: auto) {
		.modal:not([open]),
		.modal:not([open])::backdrop {
			transition:
				background-color 200ms var(--ease-out),
				overlay 200ms allow-discrete,
				display 200ms allow-discrete;
		}

		.modal:not([open]) :is(.modal-btn, .under) {
			transition:
				background-color var(--leave) var(--ease-out),
				opacity var(--leave) var(--ease-out);
		}

		.modal:not([open]) .modal-btn,
		.modal:not([open])::backdrop {
			background-color: transparent;
		}

		.modal:not([open]) .under {
			opacity: 0;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.modal:not([open]),
		.modal:not([open])::backdrop {
			transition: none;
		}
	}
</style>
