<script lang="ts">
	import { shownAnswer } from '$lib/answers';
	import Answers from '$lib/game/Answers.svelte';
	import Statistics from '$lib/game/Statistics.svelte';
	import VerticalSplit from '$lib/game/VerticalSplit.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import StatisticsLayout from '$lib/question-types/common/host/StatisticsLayout.svelte';
	import { getHostResponses, type StatisticsProps } from '$lib/question-types/common/host/types';

	let {
		bindableGameInfo = $bindable(),
		outcome,
		...shared
	}: StatisticsProps<'MultipleChoice'> = $props();

	let answers = $derived(
		outcome.choices.map(({ content, correct, count }, i) => ({
			...shownAnswer(content, i),
			correct,
			count
		}))
	);

	const hostResponses = getHostResponses();

	// Where players may pick several answers, the bars add up to more than the players. The count
	// last heard is closer, though it may miss the last one.
	let players = $derived(
		hostResponses?.list?.length ??
			(outcome.answer_mode === 'MultipleAnswers' ? outcome.answered_count : null) ??
			answers.reduce((total, answer) => total + answer.count, 0)
	);
</script>

<StatisticsLayout
	bind:bindableGameInfo
	{...shared}
	responses={{ count: players }}
	tooLong={0.7}
	smallest={1.5}
>
	<VerticalSplit>
		{#snippet top()}
			{#if players === 0}
				<div class="none" data-spoken data-appear>{m.nobody_answered()}</div>
			{/if}
			<Statistics
				statistics={answers.map(({ count, correct }) => {
					return { count, correct };
				})}
			/>
		{/snippet}
		{#snippet bottom()}
			<div class="answers-large">
				<Answers
					answers={players === 0
						? answers.map((answer) => ({ ...answer, count: undefined }))
						: answers}
				/>
			</div>
		{/snippet}
	</VerticalSplit>
</StatisticsLayout>

<style>
	.none {
		padding: 0.4em;
		font-size: 1.4em;
		opacity: 0.7;
	}

	.answers-large {
		--picture-height: 17cqh;
		--picture-height-in-rows: 14cqh;
		font-size: 1.5em;
	}
</style>
