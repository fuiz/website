<script lang="ts">
	import ThumbnailLayout from '$lib/question-types/common/editor/ThumbnailLayout.svelte';
	import { lintIssueMessage } from '$lib/question-types/common/lintMessages';
	import type { BrainstormSlide } from '$lib/types';
	import { paletteClass } from '$lib/ui/palette';
	import { brainstorm } from '../slide';

	let {
		slide
	}: {
		slide: BrainstormSlide;
	} = $props();

	let warning = $derived(lintIssueMessage(brainstorm.lint(slide)));
</script>

<ThumbnailLayout title={slide.title} media={slide.media} {warning}>
	<div class="notes">
		{#each [0, 1, 2, 3] as i (i)}
			<span class={['note', paletteClass(i)]}></span>
		{/each}
	</div>
</ThumbnailLayout>

<style>
	.notes {
		display: grid;
		grid-template-columns: repeat(4, 0.9em);
		gap: 0.2em;
		padding: 0.25em;
	}

	.note {
		aspect-ratio: 1;
		border-radius: 0.2em;
		background: var(--btn-bg);
	}
</style>
