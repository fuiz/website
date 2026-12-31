<script lang="ts">
	import { formatSliderValue } from '$lib/game/sliderFormat';
	import ThumbnailLayout from '$lib/question-types/editor/ThumbnailLayout.svelte';
	import { lintSlider } from '$lib/question-types/lint';
	import { lintIssueMessage } from '$lib/question-types/lintMessages';
	import type { SliderSlide } from '$lib/types';

	let {
		slide
	}: {
		slide: SliderSlide;
	} = $props();

	let warning = $derived(lintIssueMessage(lintSlider(slide)));

	let span = $derived(Math.max(slide.range.max - slide.range.min, Number.EPSILON));
	let correctOffset = $derived(
		Math.min(100, Math.max(0, ((slide.correct - slide.range.min) / span) * 100))
	);
</script>

<ThumbnailLayout title={slide.title} media={slide.media} {warning}>
	<div class="rail">
		<span class="mark" style:--x="{correctOffset}%"></span>
	</div>
	<div class="ends">
		<span>{formatSliderValue(slide.range.min, slide.range)}</span>
		<span>{formatSliderValue(slide.range.max, slide.range)}</span>
	</div>
</ThumbnailLayout>

<style>
	.rail {
		position: relative;
		height: 0.4em;
		margin: 0.4em 0.5em 0.2em;
		border-radius: 1em;
		background: color-mix(in srgb, currentColor 25%, transparent);
	}

	.mark {
		position: absolute;
		/* From the side the range starts on, which in Arabic is the right */
		inset-inline-start: calc(var(--x) - 0.35em);
		top: 50%;
		transform: translateY(-50%);
		width: 0.7em;
		height: 0.7em;
		border-radius: 50%;
		background: var(--primary);
	}

	.ends {
		display: flex;
		justify-content: space-between;
		padding: 0 0.5em 0.3em;
		font-size: 0.6em;
		opacity: 0.8;
	}
</style>
