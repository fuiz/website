<script lang="ts">
	import TextAnswerButton from '$lib/game/TextAnswerButton.svelte';
	import VerticalSplit from '$lib/game/VerticalSplit.svelte';
	import * as m from '$lib/paraglide/messages';
	import StatisticsLayout from '$lib/question-types/host/StatisticsLayout.svelte';
	import type { BindableGameInfo, SharedGameInfo } from '$lib/question-types/host/types';
	import type { Media } from '$lib/types';
	import Check from '~icons/custom/check';
	import Close from '~icons/custom/close';
	import { symbolsFrom } from '../shared/symbolsFrom';

	let {
		bindableGameInfo = $bindable(),
		gameInfo,
		questionText,
		axis_labels,
		answers,
		shown = undefined,
		results,
		media,
		onnext,
		onlock
	}: {
		bindableGameInfo: BindableGameInfo;
		gameInfo: SharedGameInfo;
		questionText: string;
		axis_labels: { from: string; to: string };
		answers: string[];
		/** The order players were given them in, if it is known. */
		shown?: string[] | undefined;
		results: [number, number];
		media: Media | undefined;
		onnext?: () => void;
		onlock?: (locked: boolean) => void;
	} = $props();

	let symbols = $derived(symbolsFrom(shown, answers));
</script>

<StatisticsLayout
	bind:bindableGameInfo
	{gameInfo}
	{questionText}
	{media}
	{onnext}
	{onlock}
	responses={{ count: results[0] + results[1] }}
	tooLong={0.7}
	smallest={1.5}
>
	<VerticalSplit>
		{#snippet top()}
			{#if results[0] + results[1] === 0}
				<div class="none" data-spoken data-appear>{m.nobody_answered()}</div>
			{:else}
			<div class="score-row" data-appear>
				<div class="score" data-spoken>
					{results[0]}
					<Check height="1.25em" title={m.correct()} />
				</div>
				<div class="score" data-spoken>
					{results[1]}
					<Close height="1.25em" title={m.wrong()} />
				</div>
			</div>
			{/if}
		{/snippet}
		{#snippet bottom()}
			<div class="answer-area">
				{#if axis_labels.from}
					<div class="axis-label" data-keep="from" data-appear><bdi>{axis_labels.from}</bdi></div>
				{/if}
				<div class="answer-row">
					<div class="arrow" data-keep="arrow" data-appear>
						<div class="arrow-body"></div>
						<div class="arrow-head"></div>
					</div>
					<div class="answer-list">
						{#each answers as answer, index (index)}
							<TextAnswerButton answerText={answer} index={symbols[index]} correct={undefined} />
						{/each}
					</div>
				</div>
				{#if axis_labels.to}
					<div class="axis-label" data-keep="to" data-appear><bdi>{axis_labels.to}</bdi></div>
				{/if}
			</div>
		{/snippet}
	</VerticalSplit>
</StatisticsLayout>

<style>
	.score-row {
		display: flex;
		justify-content: center;
		align-items: center;
		font-size: 2.5em;
		gap: 1em;
		padding: 0.2em;
	}

	.none {
		font-size: 1.4em;
		opacity: 0.7;
	}

	.score {
		display: inline-flex;
		font-family: var(--alternative-font);
		align-items: center;
		gap: 0.2em;
	}

	.answer-area {
		display: flex;
		flex-direction: column;
		justify-content: center;
		gap: 0.4em;
		padding: 1em;
	}

	.axis-label {
		font-size: 1.5em;
		font-family: var(--alternative-font);
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.answer-row {
		display: flex;
		justify-content: space-between;
	}

	.arrow {
		display: flex;
		align-items: center;
		padding: 0 0.5em;
		flex-direction: column;
		/* Its shape is only colours, which forced colors would drop. */
		forced-color-adjust: none;
	}

	.arrow-body {
		width: 0.2em;
		height: 100%;
		background-color: currentColor;
		box-sizing: border-box;
	}

	.arrow-head {
		width: 0;
		height: 0;
		border-left: 0.6em solid transparent;
		border-right: 0.6em solid transparent;
		border-top: 0.6em solid currentColor;
	}

	.answer-list {
		display: flex;
		flex-direction: column;
		gap: 0.15em;
		flex: 1;
		font-size: 1.5em;
	}
</style>
