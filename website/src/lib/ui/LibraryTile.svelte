<script lang="ts">
	import { localizedLanguageName } from '$lib/language/contentLanguages';
	import { fitTransparent } from '$lib/media/fitTransparent';
	import MediaFallback from '$lib/media/MediaFallback.svelte';
	import { whenBroken } from '$lib/media/whenBroken';
	import * as m from '$lib/paraglide/messages.js';
	import { getLocale } from '$lib/paraglide/runtime.js';
	import { fitWords } from '$lib/ui/fitWords';
	import Community from '~icons/ui/community';

	/** What a fuiz looks like in the library: its picture, title and a line of details */
	let {
		title,
		image,
		slidesCount,
		community,
		details,
		language,
		contentLanguage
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
		/** What the title is written in, for screen readers to say it right */
		contentLanguage?: string;
	} = $props();

	/** The picture that couldn't be loaded, which gets the stand-in */
	let broken = $state<string>();
</script>

<div class="tile">
	<!-- The title comes first, so a screen reader starts with it; the picture is moved above it -->
	<div class="info" {title}>
		<div
			class="title"
			dir="auto"
			lang={contentLanguage}
			data-transition="title"
			{@attach fitWords}
		>
			{title}
		</div>
		<div class="meta">
			{#if details}<span>{details}</span>{/if}
			{#if language}<span>{localizedLanguageName(language, getLocale())}</span>{/if}
		</div>
	</div>
	<div class="media" data-transition="cover">
		{#if image && image.src !== broken}
			<img
				src={image.src}
				alt={image.alt}
				loading="lazy"
				{@attach fitTransparent}
				{@attach whenBroken(() => (broken = image.src))}
			/>
		{:else}
			<div class="stand-in" aria-hidden="true"><MediaFallback /></div>
		{/if}
		{#if community}
			<span class="community" title={m.community_fuiz_desc()}>
				<Community height="1em" width="1em" />
				<span class="community-label">{m.community()}</span>
			</span>
		{/if}
		<span class="count">{m.slides_count({ count: slidesCount })}</span>
	</div>
</div>

<style>
	.tile {
		display: flex;
		flex-direction: column;
		height: 100%;
	}

	.media {
		order: -1;
		container-type: inline-size;
		position: relative;
		aspect-ratio: 16 / 10;
		display: flex;
		overflow: hidden;
	}

	.stand-in {
		width: 100%;
		height: 100%;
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

	.community :global(svg) {
		flex-shrink: 0;
	}

	/* On the smallest phones the words would cover half the picture: the icon alone, with the
	   words still there for screen readers */
	@container (width < 8em) {
		.community {
			padding-block: 0.3em;
		}

		.community-label {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}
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
		font-size: calc(1em * var(--fit, 1));
		/* smaller letters keep the lines, and what is below them, where they are */
		line-height: calc(1.25 / var(--fit, 1));
		min-height: calc(2.5em / var(--fit, 1));
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
		/* a word longer than the tile goes on to the next line, rather than being cut off */
		overflow-wrap: anywhere;
		hyphens: auto;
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

	.meta > * {
		min-width: 0;
		overflow-wrap: anywhere;
		hyphens: auto;
	}

	/* After rather than before, so a wrapped line never starts with it */
	.meta > :not(:last-child)::after {
		content: '·';
		margin-inline-start: 0.4em;
	}
</style>
