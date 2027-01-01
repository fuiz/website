<script lang="ts">
	import { getImageInfo } from '$lib/media/imageInfo';
	import { whenBroken } from '$lib/media/whenBroken';
	import AnswersPreview from '$lib/question-types/common/AnswersPreview.svelte';
	import Formatted from '$lib/text/Formatted.svelte';
	import { getMedia, getTitle, type IdlessFuizConfig } from '$lib/types';
	import Card from '$lib/ui/Card.svelte';

	/** Every question of a quiz that isn't the reader's own yet, to look through. */
	let {
		config,
		language = undefined,
		showAnswers
	}: {
		config: IdlessFuizConfig;
		/** What the quiz is written in, if that is known */
		language?: string;
		showAnswers: boolean;
	} = $props();

	/** Question pictures that couldn't be loaded, which leave only their description */
	const brokenPictures = $state<string[]>([]);

	/** Slides whose preview is described in the site's language rather than the quiz's */
	const describesItself = (slide: IdlessFuizConfig['slides'][number]) =>
		'FreeText' in slide || 'Brainstorm' in slide;
</script>

<ol class="slides-grid" role="list">
	{#each config.slides as slide, index (index)}
		{const title = $derived(getTitle(slide))}
		{const media = $derived(getMedia(slide))}
		<Card
			padding="0"
			class="slide-card"
			as="li"
			lang={describesItself(slide) ? undefined : language}
		>
			{#if title}
				<h3 class="slide-title" dir="auto" lang={language}><Formatted text={title} /></h3>
			{/if}
			<!-- A pin question shows its picture itself, with the correct area on it -->
			{#if !('Pin' in slide)}
				<div class="slide-media">
					{#if media}
						{const info = $derived(getImageInfo(media))}
						{#if info && brokenPictures.includes(info.src)}
							<p class="lost-media" dir="auto">{info.alt}</p>
						{:else if info}
							<img
								class="media-img"
								src={info.src}
								alt={info.alt}
								loading="lazy"
								{@attach whenBroken(() => brokenPictures.push(info.src))}
							/>
						{/if}
					{/if}
				</div>
			{/if}

			<AnswersPreview {slide} {showAnswers} />
		</Card>
	{/each}
</ol>

<style>
	.slides-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(22ch, 100%), 1fr));
		gap: 0.5em;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.slides-grid :global(.slide-card) {
		min-height: 16em;
	}

	/* Without a single picture in the quiz, nothing needs the height. */
	.slides-grid:not(:has(:global(.media-img))) :global(.slide-card) {
		min-height: 0;
	}

	/* One card per row on a phone: without a picture, only as tall as its text */
	@media (max-width: 27em) {
		.slides-grid :global(.slide-card:not(:has(.media-img))) {
			min-height: 0;
		}
	}

	.slide-title {
		flex-shrink: 0;
		margin: 0;
		padding: 0.22em 0.33em;
		font-size: 1.26em;
		font-weight: 500;
		line-height: 1.5;
		text-align: center;
		text-wrap: balance;
		overflow-wrap: anywhere;
	}

	@media (max-width: 600px) {
		.slide-title {
			font-size: 1.05em;
		}
	}

	.slide-media {
		flex: 1;
		min-height: 0;
		margin: 0.4em;
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.media-img {
		max-width: 100%;
		/* a tall picture doesn't push its answers off the screen */
		max-height: 14em;
		width: auto;
		height: auto;
		border-radius: 0.4em;
	}

	.lost-media {
		margin: 0;
		font-size: 0.85em;
		font-style: italic;
		text-align: center;
		overflow-wrap: anywhere;
		opacity: 0.75;
	}

	@media print {
		.slides-grid :global(.slide-card) {
			min-height: 0;
			break-inside: avoid;
		}
	}
</style>
