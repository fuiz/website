<script lang="ts">
	import { formatSliderValue } from '$lib/game/sliderFormat';
	import Result from '$lib/question-types/common/player/Result.svelte';
	import type { ResultProps } from '$lib/question-types/common/player/types';

	let { outcome, ...shared }: ResultProps<'Slider'> = $props();

	let { range, unit, correct, tolerance, given } = $derived(outcome);
</script>

<Result {...shared} isExact={given === correct}>
	{#snippet correctAnswer()}
		{formatSliderValue(correct, range, unit)}
		{#if tolerance}
			± {formatSliderValue(tolerance, range, unit)}
		{/if}
	{/snippet}
</Result>
