<script lang="ts">
	import type { ShownAnswer } from '$lib/answers';
	import Answers from '$lib/game/Answers.svelte';
	import AnswersLayout from '$lib/question-types/host/AnswersLayout.svelte';
	import type { BindableGameInfo, SharedGameInfo } from '$lib/question-types/host/types';
	import type { Media } from '$lib/types';

	let {
		bindableGameInfo = $bindable(),
		gameInfo,
		questionText,
		answers,
		timeLeft,
		timeStarted,
		answeredCount,
		media,
		onlock,
		onnext
	}: {
		bindableGameInfo: BindableGameInfo;
		gameInfo: SharedGameInfo;
		questionText: string;
		answers: ShownAnswer[];
		timeLeft: number | null;
		timeStarted: number | null;
		answeredCount: number;
		media: Media | null | undefined;
		onlock?: (locked: boolean) => void;
		onnext?: () => void;
	} = $props();
</script>

<AnswersLayout
	bind:bindableGameInfo
	{gameInfo}
	{questionText}
	{timeLeft}
	{timeStarted}
	{answeredCount}
	{media}
	{onlock}
	{onnext}
	tooLong={0.7}
	smallest={1.5}
>
	<div class={['answers-large', { media }]}>
		<Answers answers={answers.map((answer) => ({ ...answer, correct: undefined }))} />
	</div>
</AnswersLayout>

<style>
	.answers-large {
		font-size: 1.5em;
	}

	/* Room for the question's own picture */
	.media {
		--picture-height: 26cqh;
		--picture-height-in-rows: 18cqh;
	}
</style>
