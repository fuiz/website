<script lang="ts">
	import { shownAnswer } from '$lib/answers';
	import AnswerTile from '$lib/question-types/common/player/AnswerTile.svelte';
	import Result from '$lib/question-types/common/player/Result.svelte';
	import type { ResultProps } from '$lib/question-types/common/player/types';
	import MultipleAnswersResult from './MultipleAnswersResult.svelte';

	let { outcome, ...shared }: ResultProps<'MultipleChoice'> = $props();

	let { choices, answer_mode, given } = $derived(outcome);
</script>

{#if answer_mode === 'MultipleAnswers' && given !== null}
	<MultipleAnswersResult {...shared} {choices} picked={given} />
{:else}
	<Result {...shared}>
		{#snippet correctAnswer()}
			{#each choices as { content, correct }, i (i)}
				{#if correct}
					<p><AnswerTile index={i} answer={shownAnswer(content, i)} /></p>
				{/if}
			{/each}
		{/snippet}
	</Result>
{/if}
