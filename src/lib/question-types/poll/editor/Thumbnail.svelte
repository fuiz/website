<script lang="ts">
	import { paletteClass } from '$lib/palette';
	import ThumbnailLayout from '$lib/question-types/editor/ThumbnailLayout.svelte';
	import { lintPoll } from '$lib/question-types/lint';
	import { lintIssueMessage } from '$lib/question-types/lintMessages';
	import type { PollSlide } from '$lib/types';

	let {
		slide
	}: {
		slide: PollSlide;
	} = $props();

	let warning = $derived(lintIssueMessage(lintPoll(slide)));
</script>

<ThumbnailLayout title={slide.title} media={slide.media} {warning}>
	<div class="bars">
		{#each slide.answers as answer, i (answer.id)}
			<div class={['bar', paletteClass(i)]}></div>
		{/each}
	</div>
</ThumbnailLayout>

<style>
	.bars {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.2em;
		padding: 0.2em;
	}

	.bar {
		background: var(--btn-bg);
		border-radius: 0.6em;
		height: 0.5em;
	}
</style>
