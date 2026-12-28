<script lang="ts">
	import SliderTrack from '$lib/game/SliderTrack.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import AnswerStage from '$lib/question-types/player/AnswerStage.svelte';
	import type { Media, SliderRange } from '$lib/types';
	import FancyButton from '$lib/ui/FancyButton.svelte';

	let {
		questionText,
		name,
		score,
		media,
		range,
		unit,
		showAnswers,
		onanswer
	}: {
		questionText: string;
		name: string;
		score: number;
		media: Media | undefined;
		range: SliderRange;
		unit: string | undefined;
		showAnswers: boolean;
		onanswer: (value: number) => void;
	} = $props();

	// Start in the middle of the range, snapped to the step grid so the first
	// submitted value is one the slider can actually stop on. A slide never
	// swaps its range mid-question, so this is a starting point, not a mirror.
	// svelte-ignore state_referenced_locally
	let value = $state(midpoint(range));

	function midpoint(of: SliderRange): number {
		return of.min + Math.round((of.max - of.min) / 2 / of.step) * of.step;
	}
</script>

<AnswerStage
	{name}
	{score}
	{questionText}
	media={showAnswers ? media : undefined}
	onsubmit={() => onanswer(value)}
>
	<SliderTrack {range} {unit} bind:value interactive />
	<FancyButton>
		<div class="submit">{m.submit()}</div>
	</FancyButton>
</AnswerStage>

<style>
	.submit {
		padding: 0.2em 0.6em;
	}
</style>
