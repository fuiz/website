<script lang="ts">
	import ThumbnailLayout from '$lib/question-types/common/editor/ThumbnailLayout.svelte';
	import { lintIssueMessage } from '$lib/question-types/common/lintMessages';
	import type { PollSlide } from '$lib/types';
	import { paletteClass } from '$lib/ui/palette';
	import { poll } from '../slide';

	let {
		slide
	}: {
		slide: PollSlide;
	} = $props();

	let warning = $derived(lintIssueMessage(poll.lint(slide)));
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
