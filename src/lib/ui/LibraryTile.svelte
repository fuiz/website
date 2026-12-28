<script lang="ts">
	import { localizedLanguageName } from '$lib/contentLanguages';
	import { fitTransparent } from '$lib/media/fitTransparent';
	import MediaFallback from '$lib/media/MediaFallback.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { getLocale } from '$lib/paraglide/runtime.js';
	import Community from '~icons/material-symbols/diversity-1';

	/** What a fuiz looks like in the library: its picture, title and a line of details */
	let {
		title,
		image,
		slidesCount,
		community,
		details,
		language
	}: {
		title: string;
		image: { src: string; alt: string } | undefined;
		slidesCount: number;
		/** Made by a person rather than generated */
		community: boolean;
		/** Its subject, or its grade where the subject goes without saying */
		details?: string;
		/** Shown when the listing mixes languages */
		language?: string;
	} = $props();
</script>

<div class="tile">
	<div class="media" data-transition="cover">
		{#if image}
			<img src={image.src} alt={image.alt} loading="lazy" use:fitTransparent />
		{:else}
			<MediaFallback />
		{/if}
		{#if community}
			<span class="community" title={m.community_fuiz_desc()}>
				<Community height="1em" width="1em" />
				{m.community()}
			</span>
		{/if}
		<span class="count">{m.slides_count({ count: slidesCount })}</span>
	</div>
	<div class="info" {title}>
		<div class="title" dir="auto" data-transition="title">{title}</div>
		<div class="meta">
			{#if details}<span>{details}</span>{/if}
			{#if language}<span>{localizedLanguageName(language, getLocale())}</span>{/if}
		</div>
	</div>
</div>

<style>
	.tile {
		display: flex;
		flex-direction: column;
		height: 100%;
	}

	.media {
		position: relative;
		aspect-ratio: 16 / 10;
		display: flex;
		overflow: hidden;
	}

	img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	/* Styled like the question count, so it labels the tile without shouting */
	.community {
		position: absolute;
		top: 0.4em;
		inset-inline-start: 0.4em;
		display: inline-flex;
		align-items: center;
		gap: 0.3em;
		padding: 0.1em 0.45em;
		border-radius: 0.4em;
		background: color-mix(in srgb, black 60%, transparent);
		color: white;
		font-size: 0.7em;
		font-weight: 600;
	}

	.count {
		position: absolute;
		bottom: 0.4em;
		inset-inline-end: 0.4em;
		padding: 0.1em 0.45em;
		border-radius: 0.4em;
		background: color-mix(in srgb, black 60%, transparent);
		color: white;
		font-size: 0.7em;
		font-weight: 600;
	}

	.info {
		padding: 0.5em 0.6em 0.6em;
		font-size: 0.85em;
	}

	.title {
		font-weight: 600;
		line-height: 1.25;
		min-height: 2.5em;
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
	}

	.meta {
		display: flex;
		flex-wrap: wrap;
		column-gap: 0.4em;
		margin-top: 0.25em;
		font-size: 0.85em;
		opacity: 0.7;
		min-height: 1.3em;
	}

	/* After rather than before, so a wrapped line never starts with it */
	.meta > :not(:last-child)::after {
		content: '·';
		margin-inline-start: 0.4em;
	}
</style>
