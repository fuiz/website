<script lang="ts">
	import type { OwnAnswerProps } from '$lib/question-types/common/player/types';
	import PinBoard from '../shared/PinBoard.svelte';

	let { slide }: OwnAnswerProps<'Pin'> = $props();

	let { given } = $derived(slide.phase === 'Open' ? slide.task : slide.outcome);

	/** Where it should have been, once that is known. */
	let target = $derived(slide.phase === 'Results' ? slide.outcome.correct_area : null);
	let missed = $derived(slide.phase === 'Results' && slide.verdict !== 'Correct');
</script>

<div>
	<PinBoard
		media={slide.asked.media}
		myPin={given}
		shape={target}
		showShape={target !== null && missed}
		hug
	/>
</div>

<style>
	div {
		--board-max-height: 30dvh;
		margin-top: 0.4em;
	}
</style>
