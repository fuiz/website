<script lang="ts">
	import type { Media } from '$lib/types';
	import BrokenImageOutline from '~icons/material-symbols/broken-image-outline';
	import { fitTransparent } from './fitTransparent';
	import { getImageInfo } from './imageInfo';
	import MediaFallback from './MediaFallback.svelte';
	import { whenBroken } from './whenBroken';

	let { media, fit }: { media: Media; fit: string } = $props();

	let info = $derived(getImageInfo(media));

	/** The picture that couldn't be loaded, until it is after all. */
	let failed = $state<string>();
	let broken = $derived(info !== undefined && failed === info.src);

	const RETRIES = 8;
	let tries = { src: '', count: 0 };

	/** A picture lost to a bad connection is asked for again, as the question may be about it. */
	function lost(image: HTMLImageElement, src: string) {
		failed = src;
		if (src.startsWith('data:')) return;
		if (tries.src !== src) tries = { src, count: 0 };
		if (tries.count++ >= RETRIES) return;
		setTimeout(() => {
			// biome-ignore lint/correctness/noSelfAssign: setting it again is what loads it again
			if (image.isConnected && failed === src) image.src = image.src;
		}, 500 * tries.count);
	}
</script>

{#if info}
	{@const { src, alt } = info}
	<img
		class="img"
		class:broken
		data-spoken
		data-keep="picture"
		data-appear
		style:--fit={fit}
		{alt}
		{src}
		onload={() => {
			failed = undefined;
		}}
		{@attach (image) => {
			const { destroy } = whenBroken(image, () => lost(image, src)) ?? {};
			return destroy;
		}}
		{@attach fit === 'cover' &&
			((image) => {
				const { destroy } = fitTransparent(image) ?? {};
				return destroy;
			})}
	/>
	{#if broken}
		{#if fit !== 'cover'}
			<!-- What it shows, large enough for the room, in place of the browser's tiny mark. -->
			<div class="missing">
				<BrokenImageOutline height="2.5em" width="2.5em" aria-hidden="true" />
				{#if alt}<bdi>{alt}</bdi>{/if}
			</div>
		{:else}
			<MediaFallback />
		{/if}
	{/if}
{:else}
	<MediaFallback />
{/if}

<style>
	.img {
		display: flex;
		height: 100%;
		width: 100%;
		object-fit: var(--fit);
	}

	.img.broken {
		display: none;
	}

	.missing {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.3em;
		padding: 0.5em;
		font-size: 1.2em;
		text-align: center;
		text-wrap: balance;
		overflow-wrap: anywhere;
		color: var(--on-surface-variant);
	}
</style>
