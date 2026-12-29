<script lang="ts">
	import type { Snippet } from 'svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { qrcodegen } from '$lib/qrcodegen';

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
		let parts: Array<string> = [];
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
	onclick={() => dialogElement?.showModal()}
>
	<img class="thumb-img" src={image} alt={m.qr_code()} />
</button>

<dialog class="modal" bind:this={dialogElement} closedby="any" aria-label={m.qr_code()} onclick={pressedBeside}>
	<button type="button" class="modal-btn" title={m.close()} onclick={() => dialogElement?.close()}>
		<img class="modal-img" src={image} alt={m.qr_code()} />
		{@render children?.()}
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

	.modal {
		border: none;
		background: transparent;
		padding: 0;
		max-width: none;
		max-height: none;
	}

	.modal-btn {
		appearance: none;
		border: none;
		font: inherit;
		box-sizing: border-box;
		display: block;
		/* The card stays black on white in the dark theme too, as scanners expect. */
		background: #ffffff;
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

	dialog::backdrop {
		background-color: rgba(0, 0, 0, 0.63);
	}
</style>
