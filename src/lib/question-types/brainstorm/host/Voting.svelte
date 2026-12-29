<script lang="ts">
	import { cardSize } from '$lib/game/ResponseList.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import AnswersLayout from '$lib/question-types/host/AnswersLayout.svelte';
	import type { BindableGameInfo, SharedGameInfo } from '$lib/question-types/host/types';
	import Board from './Board.svelte';

	let {
		bindableGameInfo = $bindable(),
		gameInfo,
		questionText,
		ideas,
		maxVotes,
		timeLeft,
		timeStarted,
		answeredCount,
		onlock,
		onnext
	}: {
		bindableGameInfo: BindableGameInfo;
		gameInfo: SharedGameInfo;
		questionText: string;
		ideas: string[];
		maxVotes: number;
		timeLeft: number | null;
		timeStarted: number | null;
		answeredCount: number;
		onlock?: (locked: boolean) => void;
		onnext?: () => void;
	} = $props();

	/** Nobody can give more votes than there are ideas; phones say the same. */
	let votes = $derived(Math.min(maxVotes, ideas.length));

	let responses = $derived(ideas.map((idea) => ({ text: idea })));
</script>

<AnswersLayout
	bind:bindableGameInfo
	{gameInfo}
	{questionText}
	{timeLeft}
	{timeStarted}
	{answeredCount}
	media={undefined}
	smallest={cardSize(responses.length)}
	{onlock}
	{onnext}
>
	<Board {responses} note={m.brainstorm_vote_hint({ count: votes })} />
</AnswersLayout>
