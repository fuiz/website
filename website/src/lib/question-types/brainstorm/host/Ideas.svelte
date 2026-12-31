<script lang="ts">
	import { cardSize } from '$lib/game/ResponseList.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import AnswersLayout from '$lib/question-types/host/AnswersLayout.svelte';
	import type { BindableGameInfo, SharedGameInfo } from '$lib/question-types/host/types';
	import type { Media } from '$lib/types';
	import Bulb from '~icons/ui/bulb';
	import Board from './Board.svelte';

	// The collection half of a brainstorm: ideas land on the board live as
	// players send them, so the room can see it filling up.
	let {
		bindableGameInfo = $bindable(),
		gameInfo,
		questionText,
		ideas,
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
		ideas: string[];
		timeLeft: number | null;
		timeStarted: number | null;
		answeredCount: number;
		media: Media | null | undefined;
		onlock?: (locked: boolean) => void;
		onnext?: () => void;
	} = $props();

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
	<Board {responses} emptyMessage={m.waiting_for_ideas()} emptyIcon={Bulb} />
</AnswersLayout>
