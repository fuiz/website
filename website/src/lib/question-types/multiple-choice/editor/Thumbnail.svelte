<script lang="ts">
	import ThumbnailLayout from '$lib/question-types/common/editor/ThumbnailLayout.svelte';
	import { lintIssueMessage } from '$lib/question-types/common/lintMessages';
	import type { MultipleChoiceSlide } from '$lib/types';
	import { paletteClass } from '$lib/ui/palette';
	import { multipleChoice } from '../slide';

	let {
		slide
	}: {
		slide: MultipleChoiceSlide;
	} = $props();

	let warning = $derived(lintIssueMessage(multipleChoice.lint(slide)));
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
		height: 0.5em;
		border-radius: 0.7em;
	}
</style>
