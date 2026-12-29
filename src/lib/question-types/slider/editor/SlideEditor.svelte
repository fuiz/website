<script lang="ts">
	import { limits } from '$lib/clientOnly';
	import SliderTrack from '$lib/game/SliderTrack.svelte';
	import { formatSliderValue } from '$lib/game/sliderFormat';
	import MediaChooser from '$lib/media/MediaChooser.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import SlideEditorLayout from '$lib/question-types/editor/SlideEditorLayout.svelte';
	import type { SliderSlide } from '$lib/types';
	import NumberField from '$lib/ui/NumberField.svelte';
	import Textarea from '$lib/ui/Textarea.svelte';
	import Textfield from '$lib/ui/Textfield.svelte';

	let {
		slide = $bindable()
	}: {
		slide: SliderSlide;
	} = $props();

	// The preview only makes sense on a range that actually spans something.
	let usableRange = $derived(slide.range.max > slide.range.min && slide.range.step > 0);

	let stops = $derived(
		usableRange ? Math.floor((slide.range.max - slide.range.min) / slide.range.step) + 1 : 0
	);
	let tooManyStops = $derived(stops > limits.fuiz.slider.maxSteps);
</script>

<SlideEditorLayout>
	{#snippet media()}
		<MediaChooser bind:media={slide.media} />
	{/snippet}
	{#snippet title()}
		<Textarea
			bind:value={slide.title}
			placeholder={m.question_text()}
			id="question_title"
			required={false}
			disabled={false}
			maxLength={limits.fuiz.slider.maxTitleLength}
		/>
	{/snippet}

	<div class="editor">
		{#if usableRange}
			<div class="preview">
				<SliderTrack
					range={slide.range}
					unit={slide.unit ?? undefined}
					correct={slide.correct}
					tolerance={slide.tolerance}
				/>
			</div>
		{/if}

		<div class="fields">
			<NumberField id="slider_min" signed label={m.minimum()} bind:value={slide.range.min} />
			<NumberField id="slider_max" signed label={m.maximum()} bind:value={slide.range.max} />
			<NumberField
				id="slider_step"
				label={m.step_size()}
				bind:value={
					() => slide.range.step,
					(step) => {
						if (step > 0) slide.range.step = step;
					}
				}
			/>
			<Textfield
				id="slider_unit"
				placeholder={m.unit()}
				hint={m.unit_placeholder()}
				required={false}
				disabled={false}
				maxLength={limits.fuiz.slider.maxUnitLength}
				bind:value={
					() => slide.unit ?? '',
					(value) => (slide.unit = value.length ? value : undefined)
				}
			/>
			<NumberField id="slider_correct" signed label={m.correct_answer()} bind:value={slide.correct} />
			<NumberField
				id="slider_tolerance"
				label={m.tolerance()}
				bind:value={() => slide.tolerance, (tolerance) => (slide.tolerance = Math.max(0, tolerance))}
			/>
		</div>

		{#if !usableRange}
			<p class="warn">{m.empty_range()}</p>
		{:else if tooManyStops}
			<p class="warn">{m.too_many_stops({ count: limits.fuiz.slider.maxSteps })}</p>
		{:else if slide.correct < slide.range.min || slide.correct > slide.range.max}
			<p class="warn">{m.correct_out_of_range()}</p>
		{:else}
			<p class="hint">
				{m.slider_accepts({
					from: formatSliderValue(
						slide.correct - slide.tolerance,
						slide.range,
						slide.unit ?? undefined
					),
					to: formatSliderValue(
						slide.correct + slide.tolerance,
						slide.range,
						slide.unit ?? undefined
					)
				})}
			</p>
		{/if}
	</div>
</SlideEditorLayout>

<style>
	.editor {
		width: 100%;
		max-width: 34em;
		display: flex;
		flex-direction: column;
		gap: 0.8em;
		margin-bottom: 0.5em;
	}

	.preview {
		padding: 0 0.5em;
	}

	.fields {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(9em, 1fr));
		/* Room between rows for the names on the fields' borders. */
		gap: 0.8em 0.5em;
	}

	/* Numbers are short enough for two to a line on a phone. */
	@media (max-width: 36em) {
		.fields {
			grid-template-columns: 1fr 1fr;
		}
	}

	.hint,
	.warn {
		margin: 0;
		text-align: center;
		font-size: 0.85em;
	}

	.hint {
		opacity: 0.7;
	}

	.warn {
		color: var(--error, #b3261e);
		font-weight: 600;
	}
</style>
