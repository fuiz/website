<script lang="ts">
	import SliderTrack from '$lib/game/SliderTrack.svelte';
	import { formatSliderValue, snapSliderValue } from '$lib/game/sliderFormat';
	import { limits } from '$lib/limits';
	import MediaChooser from '$lib/media/MediaChooser.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import ExplanationField from '$lib/question-types/common/editor/ExplanationField.svelte';
	import SlideEditorLayout from '$lib/question-types/common/editor/SlideEditorLayout.svelte';
	import { lintIssueMessage } from '$lib/question-types/common/lintMessages';
	import type { SliderSlide } from '$lib/types';
	import NumberField from '$lib/ui/NumberField.svelte';
	import Textarea from '$lib/ui/Textarea.svelte';
	import Textfield from '$lib/ui/Textfield.svelte';
	import { acceptedStops, slider } from '../slide';

	let {
		slide = $bindable()
	}: {
		slide: SliderSlide;
	} = $props();

	// The preview only makes sense on a range that actually spans something.
	let usableRange = $derived(slide.range.max > slide.range.min && slide.range.step > 0);

	// Halfway through typing a number the range may not, and the fields would jump without it.
	let lastRange: SliderSlide['range'] | undefined;
	let shownRange = $derived.by(() => {
		if (usableRange) lastRange = { ...slide.range };
		return lastRange;
	});

	/** Once a new range is typed, the answer goes to its nearest end if it isn't in it. */
	function keepInRange({ target }: FocusEvent) {
		if (!usableRange || !(target instanceof HTMLInputElement)) return;
		if (target.id !== 'slider_min' && target.id !== 'slider_max') return;
		const { min, max } = slide.range;
		if (slide.correct < min || slide.correct > max) {
			slide.correct = snapSliderValue(slide.correct, slide.range);
		}
	}

	let issue = $derived(slider.lint(slide));
	let accepted = $derived(
		(issue === undefined ? acceptedStops(slide) : undefined)?.map((stop) =>
			formatSliderValue(stop, slide.range, slide.unit ?? undefined)
		)
	);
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
			centered
			rich="lines"
			required={false}
			disabled={false}
			maxLength={limits.fuiz.slider.maxTitleLength}
		/>
	{/snippet}

	<div class="editor">
		{#if shownRange}
			<div class="preview">
				<SliderTrack
					range={shownRange}
					unit={slide.unit ?? undefined}
					interactive
					label={m.correct_answer()}
					bind:value={slide.correct}
					correct={slide.correct}
					tolerance={slide.tolerance}
				/>
			</div>
		{/if}

		<!-- Only listens to the fields inside -->
		<div class="fields" onfocusout={keepInRange}>
			<NumberField id="slider_correct" signed label={m.correct_answer()} bind:value={slide.correct} />
			<NumberField
				id="slider_tolerance"
				label={m.tolerance()}
				bind:value={() => slide.tolerance, (tolerance) => (slide.tolerance = Math.max(0, tolerance))}
			/>
			<Textfield
				id="slider_unit"
				placeholder={m.unit()}
				name="above"
				hint={m.unit_placeholder()}
				required={false}
				disabled={false}
				maxLength={limits.fuiz.slider.maxUnitLength}
				bind:value={
					() => slide.unit ?? '',
					(value) => (slide.unit = value.length ? value : undefined)
				}
			/>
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
		</div>

		{#if issue}
			<p class="warn" role="status" data-problem tabindex="-1">{lintIssueMessage(issue)}</p>
		{:else if accepted}
			<p class="hint">
				{accepted[0] === accepted[1]
					? m.slider_accepts_only({ value: accepted[0] })
					: m.slider_accepts({ from: accepted[0], to: accepted[1] })}
			</p>
		{/if}
	</div>
	<ExplanationField bind:value={slide.explanation} />
</SlideEditorLayout>

<style>
	.editor {
		display: flex;
		flex-direction: column;
		gap: 0.8em;
	}

	.fields {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(9em, 1fr));
		gap: 0.6em 0.5em;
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
		color: var(--danger);
		outline: none;
		font-weight: 600;
	}
</style>
