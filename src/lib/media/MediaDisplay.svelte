<script lang="ts">
	import type { Media } from '$lib/types';
	import BrokenImageOutline from '~icons/ui/broken-picture';
	import { fitTransparent } from './fitTransparent';
	import { getImageInfo } from './imageInfo';
	import MediaFallback from './MediaFallback.svelte';
	import { whenBroken } from './whenBroken';

	let {
		media,
		fit,
		inAnswer = false
	}: {
		media: Media;
		fit: string;
		/** Whether it is one of several, which come and go with the answer they are */
		inAnswer?: boolean;
	} = $props();

	let info = $derived(getImageInfo(media));

	/** Its width over its height, once it is there */
	let shape = $state<number>();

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
	{const { src, alt } = $derived(info)}
	<img
		class={['img', { broken, inAnswer }]}
		data-spoken
		data-keep={inAnswer ? undefined : 'picture'}
		data-appear={inAnswer ? undefined : ''}
		style:--fit={fit}
		style:--shape={shape}
		{alt}
		{src}
		onload={({ currentTarget }) => {
			failed = undefined;
			const { naturalWidth, naturalHeight } = currentTarget as HTMLImageElement;
			if (naturalHeight) shape = naturalWidth / naturalHeight;
		}}
		{@attach whenBroken((image) => lost(image, src))}
		{@attach fit === 'cover' && fitTransparent}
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

	/* No larger than it shows, so that its corners are round and what is around it stays. On a
	   light ground, as most pictures without one of their own are drawn for that. */
	.img.inAnswer {
		width: min(100cqw, 100cqh * var(--shape, 1.5));
		height: auto;
		aspect-ratio: var(--shape, 1.5);
		border-radius: 0.35em;
		background: #ebe9f0;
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
