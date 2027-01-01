<script lang="ts">
	import { cardSize } from '$lib/game/ResponseList.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import StatisticsLayout from '$lib/question-types/common/host/StatisticsLayout.svelte';
	import type { StatisticsProps } from '$lib/question-types/common/host/types';
	import Board from './Board.svelte';

	let {
		bindableGameInfo = $bindable(),
		outcome,
		...shared
	}: StatisticsProps<'Brainstorm'> = $props();

	let { results } = $derived(outcome);

	let responses = $derived(results.ideas.map((idea) => ({ text: idea.text, badge: idea.votes })));
</script>

<StatisticsLayout
	bind:bindableGameInfo
	{...shared}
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
