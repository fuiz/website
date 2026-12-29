<script lang="ts">
	import TimeLeft from '$lib/game/TimeLeft.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import StatisticsLayout from '$lib/question-types/host/StatisticsLayout.svelte';
	import type { BindableGameInfo, SharedGameInfo } from '$lib/question-types/host/types';
	import type { Media } from '$lib/types';
	import { longestWord } from '$lib/ui/FitText.svelte';
	import Check from '~icons/custom/check';
	import { shortlist, tally } from './tally';

	let {
		bindableGameInfo = $bindable(),
		gameInfo,
		questionText,
		answers,
		caseSensitive,
		results,
		timeLeft = undefined,
		timeStarted = undefined,
		media = undefined,
		onlock = undefined,
		onnext = undefined
	}: {
		bindableGameInfo: BindableGameInfo;
		gameInfo: SharedGameInfo;
		questionText: string;
		answers: string[];
		caseSensitive: boolean;
		results: [string, number][];
		timeLeft?: number;
		timeStarted?: number;
		media?: Media | undefined;
		onlock?: (locked: boolean) => void;
		onnext?: () => void;
	} = $props();

	/** More rows than this are too small to read across a room. */
	const SHOWN = 10;

	let everything = $derived(tally(results, answers, caseSensitive));
	let rows = $derived(shortlist(everything, SHOWN));
	let hidden = $derived(everything.length - rows.length);
	let maxCount = $derived(Math.max(...rows.map(({ count }) => count), 1));
	let total = $derived(results.reduce((sum, [, count]) => sum + count, 0));
</script>

<StatisticsLayout
	bind:bindableGameInfo
	{gameInfo}
	{questionText}
	{media}
	{onnext}
	{onlock}
	responses={{ count: total }}
	smallest={1.6}
>
	<div class="content">
		{#if timeLeft !== undefined && timeStarted !== undefined}
			<TimeLeft {timeLeft} {timeStarted} />
		{/if}
		{#if total === 0}
			<div class="nobody" data-spoken data-appear>{m.nobody_answered()}</div>
		{/if}
		<div class="answers-center">
			<div class="answers-grid" class:none={total === 0}>
				{#each rows as { text, count, correct }, index (text)}
					<div class="label" data-appear={index} class:faded={!correct} data-spoken={correct ? '' : undefined} style:--longest={longestWord(text)}>
						{#if correct}
							<Check height="1em" title={m.correct()} />
						{/if}
						<bdi>{text}</bdi>
						<!-- The number is on the bar beside it, for those who see it -->
						{#if total > 0}<span class="for-screen-readers">: {count}</span>{/if}
					</div>
					<div class="bar-row palette-0" data-appear={index} class:faded={!correct}>
						<div class="track" aria-hidden="true">
							<div class="bar" data-grow="end" style:--width="{(count / maxCount) * 100}%">
								<span class="bar-count">{count}</span>
							</div>
						</div>
					</div>
				{/each}
			</div>
		</div>
		{#if hidden > 0}
			<div class="more">{m.and_more({ count: hidden })}</div>
		{/if}
	</div>
</StatisticsLayout>

<style>
	.content {
		height: 100%;
		display: flex;
		flex-direction: column;
		justify-content: safe center;
	}

	.answers-center {
		display: flex;
		justify-content: center;
	}

	.answers-grid {
		display: grid;
		grid-template-columns: fit-content(55%) minmax(0, 1fr);
		padding: 0.5em;
		align-items: center;
		gap: 0.5em;
		font-size: 1.6em;
		width: min(40em / var(--fit, 1), 90vw);
	}

	/* With no bars to compare, what is left goes in the middle. */
	.answers-grid.none {
		grid-template-columns: auto auto;
		justify-content: center;
	}

	.more {
		padding-bottom: 0.5em;
		text-align: center;
		font-size: calc(1.2em / var(--fit, 1));
		opacity: 0.7;
	}

	.nobody {
		padding-bottom: 0.4em;
		text-align: center;
		font-size: 1.4em;
		opacity: 0.7;
	}

	.label {
		position: relative;
		text-align: end;
		font-family: var(--alternative-font);
		/* Its only weight, said for letters it lacks: those come from another font. */
		font-weight: 800;
		/* The longest word stays whole in its half. */
		font-size: min(1em, 32em / var(--longest));
		text-wrap: balance;
		line-height: 1.25;
		overflow-wrap: anywhere;
	}

	.for-screen-readers {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

	.label :global(svg) {
		vertical-align: -0.12em;
	}

	.label.faded {
		opacity: 0.5;
	}

	.bar-row {
		display: flex;
		align-items: center;
		height: 1.8em;
	}

	.bar-row.faded {
		opacity: 0.5;
	}

	.track {
		flex: 1;
		height: 100%;
		min-width: 0;
	}

	.bar {
		border-radius: 0.4em;
		height: 100%;
		min-width: 1.6em;
		width: var(--width);
		background: var(--btn-bg);
		border: 0.15em solid var(--btn-deep);
		display: flex;
		align-items: center;
		justify-content: flex-end;
		padding: 0 0.4em;
		box-sizing: border-box;
		color: var(--palette-light);
	}

	.bar-count {
		font-family: var(--alternative-font);
		font-weight: bold;
	}

	@media (max-width: 600px) {
		.answers-grid {
			font-size: 1.15em;
		}
	}
</style>
