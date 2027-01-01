<script lang="ts">
	import PinBoard from '$lib/question-types/pin/shared/PinBoard.svelte';
	import type { IdlessPinSlide } from '$lib/types';

	let {
		slide,
		showAnswers
	}: {
		slide: IdlessPinSlide;
		showAnswers: boolean;
	} = $props();
</script>

<div class="preview">
	<PinBoard
		media={slide.media}
		shape={slide.correct_area ?? undefined}
		showShape={showAnswers && slide.correct_area != null}
		hug
	/>
</div>

<style>
	.preview {
		--board-max-height: 14em;
		flex: 1;
		display: flex;
		align-items: center;
		margin: 0.4em;
	}

	/* Nothing to drag here, so a swipe over the picture scrolls the page */
	.preview :global(.frame) {
		touch-action: auto;
	}
</style>
