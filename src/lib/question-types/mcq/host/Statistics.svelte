<script lang="ts">
	import type { ShownAnswer } from '$lib/answers';
	import Answers from '$lib/game/Answers.svelte';
	import Statistics from '$lib/game/Statistics.svelte';
	import TimeLeft from '$lib/game/TimeLeft.svelte';
	import VerticalSplit from '$lib/game/VerticalSplit.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import StatisticsLayout from '$lib/question-types/host/StatisticsLayout.svelte';
	import {
		type BindableGameInfo,
		getHostResponses,
		type SharedGameInfo
	} from '$lib/question-types/host/types';
	import type { Media } from '$lib/types';

	let {
		bindableGameInfo = $bindable(),
		gameInfo,
		questionText,
		answers,
		answeredCount = undefined,
		timeLeft = undefined,
		timeStarted = undefined,
		media,
		onlock,
		onnext
	}: {
		bindableGameInfo: BindableGameInfo;
		gameInfo: SharedGameInfo;
		questionText: string;
		answers: (ShownAnswer & { count: number; correct: boolean })[];
		/** The count last heard while players could pick several, which may miss the last one. */
		answeredCount?: number | undefined;
		timeLeft?: number;
		timeStarted?: number;
		media?: Media | undefined;
		onlock?: (locked: boolean) => void;
		onnext?: () => void;
	} = $props();

	const hostResponses = getHostResponses();

	// Where players may pick several answers, the bars add up to more than the players.
	let players = $derived(
		hostResponses?.list?.length ??
			answeredCount ??
			answers.reduce((total, answer) => total + answer.count, 0)
	);
</script>

<StatisticsLayout
	bind:bindableGameInfo
	{gameInfo}
	{questionText}
	{media}
	{onnext}
	{onlock}
	responses={{ count: players }}
	tooLong={0.7}
	smallest={1.5}
>
	<VerticalSplit>
		{#snippet top()}
			{#if timeLeft !== undefined && timeStarted !== undefined}
				<TimeLeft {timeLeft} {timeStarted} />
			{/if}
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
