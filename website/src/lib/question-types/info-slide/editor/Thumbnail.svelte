<script lang="ts">
	import ThumbnailLayout from '$lib/question-types/editor/ThumbnailLayout.svelte';
	import { lintInfoSlide } from '$lib/question-types/lint';
	import { lintIssueMessage } from '$lib/question-types/lintMessages';
	import Formatted from '$lib/text/Formatted.svelte';
	import type { InfoSlide } from '$lib/types';

	let {
		slide
	}: {
		slide: InfoSlide;
	} = $props();

	let warning = $derived(lintIssueMessage(lintInfoSlide(slide)));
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
