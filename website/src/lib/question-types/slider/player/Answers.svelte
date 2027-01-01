<script lang="ts">
	import SliderTrack from '$lib/game/SliderTrack.svelte';
	import { snapSliderValue } from '$lib/game/sliderFormat';
	import * as m from '$lib/paraglide/messages.js';
	import AnswerStage from '$lib/question-types/common/player/AnswerStage.svelte';
	import { keepDraft } from '$lib/question-types/common/player/draft';
	import type { AnswersProps } from '$lib/question-types/common/player/types';
	import FancyButton from '$lib/ui/FancyButton.svelte';

	let { name, score, questionText, media, showAnswers, task, onanswer }: AnswersProps<'Slider'> =
		$props();

	let { range, unit } = $derived(task);

	// Start in the middle of the range, snapped to the step grid so the first
	// submitted value is one the slider can actually stop on. A slide never
	// swaps its range mid-question, so this is a starting point, not a mirror.
	// svelte-ignore state_referenced_locally
	const draft = keepDraft('Slider', questionText);
	const kept = draft.read();
	// svelte-ignore state_referenced_locally
	let value = $state(
		snapSliderValue(typeof kept === 'number' ? kept : (range.min + range.max) / 2, range)
	);
	$effect(() => draft.write(value));

	/** Past this many steps, a finger covers several of them at once. */
	const EASY_STEPS = 40;
	let fine = $derived((range.max - range.min) / range.step > EASY_STEPS);
</script>

<AnswerStage
	{name}
	{score}
	{questionText}
	media={showAnswers ? media : undefined}
	onsubmit={() => onanswer({ Number: value })}
>
	<SliderTrack {range} {unit} bind:value interactive {fine} />
	<FancyButton type="submit">
		<span class="submit">{m.submit()}</span>
	</FancyButton>
</AnswerStage>

<style>
	.submit {
		display: block;
		padding: 0.2em 0.6em;
	}
</style>
