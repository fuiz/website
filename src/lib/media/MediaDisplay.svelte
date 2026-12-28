<script lang="ts">
	import type { Media } from '$lib/types';
	import { fitTransparent } from './fitTransparent';
	import { getImageInfo } from './imageInfo';
	import MediaFallback from './MediaFallback.svelte';

	let { media, fit }: { media: Media; fit: string } = $props();

	let info = $derived(getImageInfo(media));
</script>

{#if info}
	{#if fit === 'cover'}
		<img class="img" data-spoken style:--fit={fit} alt={info.alt} src={info.src} use:fitTransparent />
	{:else}
		<img class="img" data-spoken style:--fit={fit} alt={info.alt} src={info.src} />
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
</style>
