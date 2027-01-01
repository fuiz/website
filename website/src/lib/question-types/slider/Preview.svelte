<script lang="ts">
	import { formatSliderValue } from '$lib/game/sliderFormat';
	import type { IdlessSliderSlide } from '$lib/types';

	let {
		slide,
		showAnswers
	}: {
		slide: IdlessSliderSlide;
		showAnswers: boolean;
	} = $props();

	let unit = $derived(slide.unit ?? undefined);
	let span = $derived(Math.max(slide.range.max - slide.range.min, Number.EPSILON));
	let correctOffset = $derived(
		Math.min(100, Math.max(0, ((slide.correct - slide.range.min) / span) * 100))
	);
</script>

<div class="preview" style:--at={correctOffset / 100}>
	{#if showAnswers}
		<div class="correct">
			<!-- a sum, which reads left to right in every language -->
			<bdi dir="ltr">
				{formatSliderValue(slide.correct, slide.range, unit)}
				{#if slide.tolerance > 0}
					<span class="tolerance">± {formatSliderValue(slide.tolerance, slide.range, unit)}</span>
				{/if}
			</bdi>
		</div>
	{/if}
	<div class="rail">
		{#if showAnswers}
			<span class="mark"></span>
		{/if}
	</div>
	<div class="ends">
		<span>{formatSliderValue(slide.range.min, slide.range, unit)}</span>
		<span>{formatSliderValue(slide.range.max, slide.range, unit)}</span>
	</div>
</div>

<style>
	.preview {
		flex-shrink: 0;
		padding: 0.5em 0.6em;
		display: flex;
		flex-direction: column;
		gap: 0.3em;
	}

	.rail {
		position: relative;
		height: 0.5em;
		border-radius: 1em;
		background: color-mix(in srgb, var(--on-surface) 20%, transparent);
	}

	.mark {
		position: absolute;
		inset-inline-start: calc(var(--at) * 100%);
		top: 50%;
		translate: -50% -50%;
		width: 0.8em;
		height: 0.8em;
		border-radius: 50%;
		background: var(--primary);
	}

	.mark:dir(rtl) {
		translate: 50% -50%;
	}

	.ends {
		display: flex;
		justify-content: space-between;
		font-size: 0.75em;
		font-family: var(--alternative-font);
	}

	.ends > * {
		opacity: 0.75;
	}

	/* Above its mark, sliding along with it but never past either end */
	.correct {
		position: relative;
		width: fit-content;
		inset-inline-start: calc(var(--at) * 100%);
		translate: calc(var(--at) * -100%);
		font-family: var(--alternative-font);
		font-size: 0.85em;
		line-height: 1.2;
		color: color-mix(in srgb, var(--primary) 45%, var(--on-surface));
		font-weight: 700;
	}

	.correct:dir(rtl) {
		translate: calc(var(--at) * 100%);
	}

	.tolerance {
		font-weight: 400;
		white-space: nowrap;
	}

	@media (forced-colors: active) {
		.rail {
			border: 1px solid;
		}

		.mark {
			forced-color-adjust: none;
			background: Highlight;
		}
	}
</style>
