<script lang="ts">
	import { env } from '$env/dynamic/public';
	import TextBar from '$lib/game/TextBar.svelte';
	import ZoomableImage from '$lib/media/ZoomableImage.svelte';
	import PlayerLayout from '$lib/question-types/player/PlayerLayout.svelte';
	import type { Media } from '$lib/types';

	let {
		name,
		score,
		questionText,
		media
	}: {
		name: string;
		score: number;
		questionText: string;
		media: Media | null | undefined;
	} = $props();
</script>

<svelte:head>
	{#if media && 'Corkboard' in media.Image}
		<link
			rel="preload"
			as="image"
			href={env.PUBLIC_CORKBOARD_URL + '/get/' + media.Image.Corkboard.id}
		/>
	{/if}
</svelte:head>

<PlayerLayout {name} {score}>
	<!-- The question and the picture fade in as the announcement leaves, each by itself: all of
	     the screen coming up from below would bring a scroll bar with it. -->
	<div class={['content', { 'has-media': media }]}>
		<!-- Above the picture, as on the screens to answer on. -->
		<TextBar text={questionText} fit />
		{#if media}
			<div class="media" data-appear>
				<ZoomableImage {media} hug />
			</div>
		{/if}
	</div>
</PlayerLayout>

<style>
	.content {
		height: 100%;
		display: flex;
		flex-direction: column;
		overflow-y: auto;
		/* Safe, so a long question scrolls instead of running off the top. */
		justify-content: safe center;
		container-type: size;
		--text-bar-height: 90cqh;
	}

	.content.has-media {
		--text-bar-height: 45cqh;
	}

	/* Up to 40vh; gives up height before the rest is squeezed, down to 20dvh. */
	.media {
		flex: 0 1 auto;
		max-height: 40vh;
		min-height: 20dvh;
		/* Where the browser can tell, a wide picture isn't held open past its own height. */
		min-height: calc-size(max-content, min(size, 20dvh));
		padding: 0.5em;
		box-sizing: border-box;
	}

	/* On its side, a phone has room for the picture next to the question, as on the
	   screen for answering that follows. */
	@media (max-height: 30rem) and (min-width: 25rem) and (min-aspect-ratio: 3 / 2) {
		.content.has-media {
			display: grid;
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
			align-content: safe center;
			--text-bar-width: 48cqw;
			--text-bar-height: 90cqh;
			align-items: center;
		}

		.has-media .media {
			grid-area: 1 / 1;
			height: 75dvh;
			max-height: none;
		}
	}
</style>
