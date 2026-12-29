<script lang="ts">
	import { paletteClass } from '$lib/palette';
	import ThumbnailLayout from '$lib/question-types/editor/ThumbnailLayout.svelte';
	import { lintTypeAnswer } from '$lib/question-types/lint';
	import { lintIssueMessage } from '$lib/question-types/lintMessages';
	import type { TypeAnswer } from '$lib/types';

	let {
		slide
	}: {
		slide: TypeAnswer;
	} = $props();

	let warning = $derived(lintIssueMessage(lintTypeAnswer(slide)));
</script>

<ThumbnailLayout title={slide.title} media={slide.media} {warning}>
	<div class={['bars', { pairs: slide.answers.length > 4 }]}>
		{#each slide.answers.slice(0, 8) as answer, i (answer.id)}
			<div class={['bar', paletteClass(i)]}></div>
		{/each}
	</div>
</ThumbnailLayout>

<style>
	.bars {
		display: grid;
		gap: 0.2em;
		padding: 0.2em;
	}

	/* More would leave no room for the question and its picture */
	.pairs {
		grid-template-columns: 1fr 1fr;
	}

	.bar {
		border: 0.1em solid var(--btn-bg);
		box-sizing: border-box;
		border-radius: 0.6em;
		height: 0.6em;
	}
</style>
