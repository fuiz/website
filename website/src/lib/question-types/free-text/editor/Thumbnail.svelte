<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import ThumbnailLayout from '$lib/question-types/common/editor/ThumbnailLayout.svelte';
	import { lintIssueMessage } from '$lib/question-types/common/lintMessages';
	import type { FreeTextSlide } from '$lib/types';
	import OpenEnded from '~icons/custom/slide-open-ended';
	import WordCloud from '~icons/custom/slide-word-cloud';
	import { freeText } from '../slide';

	let {
		slide
	}: {
		slide: FreeTextSlide;
	} = $props();

	let Icon = $derived(slide.mode === 'WordCloud' ? WordCloud : OpenEnded);
	let warning = $derived(lintIssueMessage(freeText.lint(slide)));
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
