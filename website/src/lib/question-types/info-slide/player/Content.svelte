<script lang="ts">
	import FeedbackSign from '$lib/feedback/FeedbackSign.svelte';
	import ZoomableImage from '$lib/media/ZoomableImage.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import PlayerLayout from '$lib/question-types/common/player/PlayerLayout.svelte';
	import Formatted from '$lib/text/Formatted.svelte';
	import type { Media } from '$lib/types';

	let {
		name,
		score,
		title,
		body,
		media,
		showAnswers
	}: {
		name: string;
		score: number;
		title: string;
		body: string | null | undefined;
		media: Media | null | undefined;
		/** When the host hides content from phones, players just see the heading. */
		showAnswers: boolean;
	} = $props();

	let onHost = $derived(!showAnswers && (media !== undefined || !!body));
</script>

<PlayerLayout {name} {score}>
	<div class="slide">
		{#if media && showAnswers}
			<div class="media">
				<ZoomableImage {media} hug />
			</div>
		{/if}
		<div class="text">
			<h1 class={{ long: title.length > 60 }} dir="auto" data-spoken><Formatted text={title} /></h1>
			{#if body && showAnswers}
				<p dir="auto" data-spoken><Formatted text={body} /></p>
			{/if}
		</div>
		{#if onHost}
			<FeedbackSign variant="look" captionMaxWidth="24ch">{m.look_at_screen()}</FeedbackSign>
		{/if}
	</div>
</PlayerLayout>

<style>
	.slide {
		height: 100%;
		display: flex;
		flex-direction: column;
		align-items: center;
		/* Safe, so a long body scrolls instead of running off the top. */
		justify-content: safe center;
		overflow-y: auto;
		gap: 1.5em;
		padding: 1.2em;
		box-sizing: border-box;
		text-align: center;
	}

	/* Up to 35dvh; gives up height before the text is squeezed, down to 20dvh. */
	.media {
		width: 100%;
		flex: 0 1 auto;
		max-height: 35dvh;
		min-height: 20dvh;
		/* Where the browser can tell, a wide picture isn't held open past its own height. */
		min-height: calc-size(max-content, min(size, 20dvh));
	}

	h1 {
		font-family: var(--alternative-font);
		font-size: 1.8em;
		line-height: 1.2;
		margin: 0 0 0.3em;
		overflow-wrap: anywhere;
	}

	/* A sentence rather than a title, and it would fill a phone by itself. */
	h1.long {
		font-size: 1.35em;
		line-height: 1.3;
	}

	p {
		margin: 0;
		line-height: 1.5;
		opacity: 0.85;
		white-space: pre-wrap;
	}
</style>
