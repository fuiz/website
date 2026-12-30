<script lang="ts">
	import type { Media } from '$lib/types';
	import { getImageInfo } from './imageInfo';

	/** An answer that is a picture, in a line of text or a small tile. */
	let { media }: { media: Media } = $props();

	let info = $derived(getImageInfo(media));
</script>

{#if info}<img src={info.src} alt={info.alt} />{/if}

<style>
	img {
		display: inline-block;
		vertical-align: middle;
		max-width: 100%;
		width: auto;
		height: auto;
		min-width: 1.5em;
		min-height: 1.5em;
		max-height: var(--small-picture, 3.2em);
		border-radius: 0.3em;
		object-fit: contain;
		background: #ebe9f0;
		/* Or a white one would have no edge on a card */
		outline: 1px solid rgb(0 0 0 / 0.15);
		outline-offset: -1px;
		color: #222;
	}
</style>
