<script lang="ts">
	import { shownAnswer } from '$lib/answers';
	import AnswerTile from '$lib/question-types/common/player/AnswerTile.svelte';
	import type { OwnAnswerProps } from '$lib/question-types/common/player/types';

	let { slide, showAnswers }: OwnAnswerProps<'Poll'> = $props();

	let { given, choices } = $derived(slide.phase === 'Open' ? slide.task : slide.outcome);

	/** Whether the player has seen more of the choices than their symbols. */
	let seen = $derived(slide.phase === 'Results' || showAnswers);
</script>

{#if given !== null}
	<AnswerTile index={given} answer={seen ? shownAnswer(choices[given], given) : undefined} mine />
{/if}
