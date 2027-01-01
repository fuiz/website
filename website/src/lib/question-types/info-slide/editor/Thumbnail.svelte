<script lang="ts">
	import ThumbnailLayout from '$lib/question-types/common/editor/ThumbnailLayout.svelte';
	import { lintIssueMessage } from '$lib/question-types/common/lintMessages';
	import Formatted from '$lib/text/Formatted.svelte';
	import type { InfoSlide } from '$lib/types';
	import { infoSlide } from '../slide';

	let {
		slide
	}: {
		slide: InfoSlide;
	} = $props();

	let warning = $derived(lintIssueMessage(infoSlide.lint(slide)));
</script>

<ThumbnailLayout title={slide.title} media={slide.media} {warning}>
	{#if slide.body}
		<div class="body" dir="auto"><Formatted text={slide.body} compact /></div>
	{/if}
</ThumbnailLayout>

<style>
	.body {
		padding: 0 0.4em 0.2em;
		font-size: 0.6em;
		line-height: 1.3;
		opacity: 0.7;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
</style>
