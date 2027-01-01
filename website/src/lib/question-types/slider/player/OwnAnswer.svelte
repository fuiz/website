<script lang="ts">
	import { formatSliderValue } from '$lib/game/sliderFormat';
	import type { OwnAnswerProps } from '$lib/question-types/common/player/types';
	import Words from '$lib/question-types/common/player/Words.svelte';

	let { slide }: OwnAnswerProps<'Slider'> = $props();

	let { given, range, unit } = $derived(slide.phase === 'Open' ? slide.task : slide.outcome);
</script>

{#if given !== null}
	<Words text={formatSliderValue(given, range, unit)} />
{/if}
