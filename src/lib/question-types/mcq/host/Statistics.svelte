<script lang="ts">
	import { getContext } from 'svelte';
	import Answers from '$lib/game/Answers.svelte';
	import Statistics from '$lib/game/Statistics.svelte';
	import TimeLeft from '$lib/game/TimeLeft.svelte';
	import VerticalSplit from '$lib/game/VerticalSplit.svelte';
	import StatisticsLayout from '$lib/question-types/host/StatisticsLayout.svelte';
	import {
		type BindableGameInfo,
		HOST_RESPONSES,
		type HostResponses,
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
		answers: { text: string; count: number; correct: boolean }[];
		/** The count last heard while players could pick several, which may miss the last one. */
		answeredCount?: number | undefined;
		timeLeft?: number;
		timeStarted?: number;
		media?: Media | undefined;
		onlock?: (locked: boolean) => void;
		onnext?: () => void;
	} = $props();

	const hostResponses = getContext<HostResponses | undefined>(HOST_RESPONSES);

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
>
	<VerticalSplit>
		{#snippet top()}
			{#if timeLeft !== undefined && timeStarted !== undefined}
				<TimeLeft {timeLeft} {timeStarted} />
			{/if}
			<Statistics
				statistics={answers.map(({ count, correct }) => {
					return { count, correct };
				})}
			/>
		{/snippet}
		{#snippet bottom()}
			<div class="answers-large">
				<Answers {answers} />
			</div>
		{/snippet}
	</VerticalSplit>
</StatisticsLayout>

<style>
	.answers-large {
		font-size: 1.5em;
	}
</style>
