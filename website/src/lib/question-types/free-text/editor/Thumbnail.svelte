<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import ThumbnailLayout from '$lib/question-types/editor/ThumbnailLayout.svelte';
	import { lintFreeText } from '$lib/question-types/lint';
	import { lintIssueMessage } from '$lib/question-types/lintMessages';
	import type { FreeTextSlide } from '$lib/types';
	import OpenEnded from '~icons/custom/slide-open-ended';
	import WordCloud from '~icons/custom/slide-word-cloud';

	let {
		slide
	}: {
		slide: FreeTextSlide;
	} = $props();

	let Icon = $derived(slide.mode === 'WordCloud' ? WordCloud : OpenEnded);
	let warning = $derived(lintIssueMessage(lintFreeText(slide)));
</script>

<ThumbnailLayout title={slide.title} media={slide.media} {warning}>
	<div class="label">
		<Icon height="1.5em" width="1.5em" />
		{slide.mode === 'WordCloud' ? m.word_cloud() : m.open_ended()}
	</div>
</ThumbnailLayout>

<style>
	.label {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.4em;
		font-size: 0.65em;
		padding: 0.3em;
		opacity: 0.7;
	}
</style>
