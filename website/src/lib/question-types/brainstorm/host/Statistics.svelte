<script lang="ts">
	import { cardSize } from '$lib/game/ResponseList.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import StatisticsLayout from '$lib/question-types/host/StatisticsLayout.svelte';
	import type { BindableGameInfo, SharedGameInfo } from '$lib/question-types/host/types';
	import type { BrainstormResults, Media } from '$lib/types';
	import Board from './Board.svelte';

	let {
		bindableGameInfo = $bindable(),
		gameInfo,
		questionText,
		results,
		media,
		onnext,
		onlock
	}: {
		bindableGameInfo: BindableGameInfo;
		gameInfo: SharedGameInfo;
		questionText: string;
		results: BrainstormResults;
		media: Media | null | undefined;
		onnext?: () => void;
		onlock?: (locked: boolean) => void;
	} = $props();

	let responses = $derived(results.ideas.map((idea) => ({ text: idea.text, badge: idea.votes })));
</script>

<StatisticsLayout
	bind:bindableGameInfo
	{gameInfo}
	{questionText}
	{media}
	{onnext}
	{onlock}
	responses={{ count: results.contributor_count }}
	smallest={cardSize(responses.length)}
>
	<Board
		{responses}
		badgeLabel={m.votes()}
		emptyMessage={m.nobody_answered()}
		note={results.ideas.length === 0 ? '' : m.brainstorm_summary({
			ideas: results.ideas.length,
			contributors: results.contributor_count,
			voters: results.voter_count
		})}
	/>
</StatisticsLayout>
