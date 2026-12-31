<script lang="ts">
	import ResponseList, { cardSize } from '$lib/game/ResponseList.svelte';
	import WordCloud from '$lib/game/WordCloud.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import StatisticsLayout from '$lib/question-types/host/StatisticsLayout.svelte';
	import type { BindableGameInfo, SharedGameInfo } from '$lib/question-types/host/types';
	import type { FreeTextMode, FreeTextResults, Media } from '$lib/types';

	let {
		bindableGameInfo = $bindable(),
		gameInfo,
		questionText,
		mode,
		results,
		media,
		onnext,
		onlock
	}: {
		bindableGameInfo: BindableGameInfo;
		gameInfo: SharedGameInfo;
		questionText: string;
		mode: FreeTextMode;
		results: FreeTextResults;
		media: Media | null | undefined;
		onnext?: () => void;
		onlock?: (locked: boolean) => void;
	} = $props();

	let responses = $derived(
		// Said once is the usual case, so only repeats are worth a number.
		results.entries.map(({ text, count }) => (count > 1 ? { text, badge: count } : { text }))
	);
</script>

<StatisticsLayout
	bind:bindableGameInfo
	{gameInfo}
	{questionText}
	{media}
	{onnext}
	{onlock}
	responses={{ count: results.total_count }}
	smallest={mode === 'OpenEnded' ? cardSize(responses.length) : undefined}
>
	<div class="content">
		{#if results.total_count > 0}
			<div class="summary" data-spoken data-appear>
				{m.responses_from({ entries: results.total_entries, players: results.total_count })}
			</div>
		{/if}
		<div class="body">
			{#if mode === 'WordCloud'}
				<WordCloud entries={results.entries} emptyMessage={m.nobody_answered()} />
			{:else}
				<ResponseList {responses} emptyMessage={m.nobody_answered()} badgeLabel={m.times_said()} />
			{/if}
		</div>
	</div>
</StatisticsLayout>

<style>
	.content {
		height: 100%;
		display: flex;
		flex-direction: column;
		min-height: 0;
	}

	.summary {
		text-align: center;
		padding: 0.4em;
		text-wrap: balance;
		opacity: 0.7;
		font-family: var(--alternative-font);
	}

	@media (min-width: 601px) {
		.summary {
			font-size: 1.2em;
		}
	}

	.body {
		flex: 1;
		min-height: 0;
	}
</style>
