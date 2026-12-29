<script lang="ts">
	import PinBoard from '$lib/game/PinBoard.svelte';
	import { formatSliderValue } from '$lib/game/sliderFormat';
	import { isPinOnTarget } from '$lib/question-types/pin/shared/correctness';
	import { isolate } from '$lib/util';
	import type { State } from '.';
	import AnswerTile from './AnswerTile.svelte';

	/**
	 * What the player answered, looking the same while waiting for the others as in the results.
	 * It is named as the control it was given with, so it is seen to come from there.
	 */
	let {
		slide,
		showAnswers
	}: {
		slide: Extract<State, { Slide: unknown }>['Slide'];
		/** Whether the answers may be read on phones before the results. */
		showAnswers: boolean;
	} = $props();

	let isOver = $derived(Object.values(slide)[0] === 'AnswersResults');

	/** The words of a choice, or nothing where the player has only seen its symbol so far. */
	function wordsOf(choice: { Text: string } | undefined) {
		return isOver || showAnswers ? choice?.Text : undefined;
	}
</script>

{#if 'MultipleChoice' in slide}
	{#if slide.answered !== undefined}
		<div class="tiles">
			{#each [slide.answered].flat().toSorted((a, b) => a - b) as index (index)}
				<AnswerTile {index} text={wordsOf(slide.answers?.[index])} mine />
			{/each}
		</div>
	{/if}
{:else if 'Poll' in slide}
	{#if slide.answered !== undefined}
		<AnswerTile index={slide.answered} text={wordsOf(slide.answers?.[slide.answered])} mine />
	{/if}
{:else if 'TypeAnswer' in slide}
	<span class="words" data-keep="mine">{slide.answered}</span>
{:else if 'Order' in slide}
	<ol>
		{#each slide.answered ?? [] as item, index (index)}
			<li data-keep="item-{index}">{item}</li>
		{/each}
	</ol>
{:else if 'Slider' in slide}
	{#if slide.answered !== undefined}
		<span class="words" data-keep="mine">
			{formatSliderValue(slide.answered, slide.range ?? { min: 0, max: 100, step: 1 }, slide.unit)}
		</span>
	{/if}
{:else if 'Scale' in slide}
	<span class="point" data-keep="point-{slide.answered}">{slide.answered}</span>
{:else if 'Pin' in slide}
	{@const { correct_area: target, answered } = slide}
	<div class="pin">
		<PinBoard
			media={slide.media}
			myPin={answered}
			shape={target ?? undefined}
			showShape={Boolean(target) && !isPinOnTarget(answered, target ?? undefined)}
			hug
		/>
	</div>
{:else if 'FreeText' in slide}
	<span class="words" data-keep="mine">{slide.answered?.map(isolate).join(' · ')}</span>
{:else if 'Brainstorm' in slide}
	<!-- Their own ideas, unless it is the votes that were just given. -->
	{@const { contributed, answered, ideas } = slide}
	{#if answered !== undefined && (slide.Brainstorm === 'VotingAnnouncement' || contributed === undefined)}
		{#each answered as picked (picked)}
			<p data-keep="idea-{picked}">{ideas?.[picked] ?? ''}</p>
		{/each}
	{:else}
		<span class="words" data-keep="mine">{contributed?.map(isolate).join(' · ')}</span>
	{/if}
{/if}

<style>
	.tiles {
		display: inline-flex;
		flex-wrap: wrap;
		justify-content: inherit;
		gap: 0.4em;
	}

	/* What moves needs a box of its own, with room around the words for the colour it had. */
	.words {
		display: inline-block;
		max-width: 100%;
		box-sizing: border-box;
		margin-inline: -0.3em;
		padding-inline: 0.3em;
		border-radius: 0.3em;
		text-decoration: inherit;
	}

	.point {
		display: inline-grid;
		place-items: center;
		min-width: 1.9em;
		height: 1.9em;
		box-sizing: border-box;
		padding-inline: 0.3em;
		margin-top: 0.2em;
		border-radius: 0.5em;
		background: var(--primary);
		color: var(--on-primary);
		font-family: var(--alternative-font);
		font-weight: 800;
	}

	.pin {
		--board-max-height: 30dvh;
		margin-top: 0.4em;
	}
</style>
