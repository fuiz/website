<script lang="ts">
	import { shownAnswer } from '$lib/answers';
	import PinBoard from '$lib/game/PinBoard.svelte';
	import { formatSliderValue } from '$lib/game/sliderFormat';
	import { getTextDirection } from '$lib/paraglide/runtime';
	import { isPinOnTarget } from '$lib/question-types/pin/shared/correctness';
	import Formatted from '$lib/text/Formatted.svelte';
	import type { TextOrMedia } from '$lib/types';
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

	/** A choice, or nothing where the player has only seen its symbol so far. */
	function seen(choice: TextOrMedia | undefined, index: number) {
		return choice && (isOver || showAnswers) ? shownAnswer(choice, index) : undefined;
	}
</script>

{#if 'MultipleChoice' in slide}
	{#if slide.answered !== undefined}
		<ul role="list" class="tiles">
			{#each [slide.answered].flat().toSorted((a, b) => a - b) as index (index)}
				<li><AnswerTile {index} answer={seen(slide.answers?.[index], index)} mine /></li>
			{/each}
		</ul>
	{/if}
{:else if 'Poll' in slide}
	{#if slide.answered !== undefined}
		<AnswerTile index={slide.answered} answer={seen(slide.answers?.[slide.answered], slide.answered)} mine />
	{/if}
{:else if 'TypeAnswer' in slide}
	<span class="words" data-keep="mine">{slide.answered}</span>
{:else if 'Order' in slide}
	<!-- The numbers stay on the side of the page the list is on, whichever way the answers run. -->
	<ol dir={getTextDirection()}>
		{#each slide.answered ?? [] as item, index (index)}
			<li data-keep="item-{index}">
				<bdi class={{ 'in-place': isOver && slide.answers?.[index] === item }}><Formatted text={item} /></bdi>
			</li>
		{/each}
	</ol>
{:else if 'Slider' in slide}
	{#if slide.answered !== undefined}
		<span class="words" data-keep="mine">
			{formatSliderValue(slide.answered, slide.range ?? { min: 0, max: 100, step: 1 }, slide.unit)}
		</span>
	{/if}
{:else if 'Scale' in slide}
	{const { answered, points, labels } = $derived(slide)}
	{const end = $derived(answered === points?.[0] ? labels?.low : answered === points?.at(-1) ? labels?.high : undefined)}
	<span class="point" data-keep="point-{answered}">{answered}</span>
	{#if end}<bdi class="end">{end}</bdi>{/if}
{:else if 'Pin' in slide}
	{const { correct_area: target, answered } = $derived(slide)}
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
	{const { contributed, answered, ideas } = $derived(slide)}
	{#if answered !== undefined && (slide.Brainstorm === 'VotingAnnouncement' || contributed === undefined)}
		{#each answered as picked (picked)}
			<p data-keep="idea-{picked}"><bdi>{ideas?.[picked] ?? ''}</bdi></p>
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
		max-width: 100%;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.tiles li {
		display: flex;
		max-width: 100%;
	}

	/* An item that was put right isn't crossed out with the others: a box like this doesn't take
	   over the line. */
	.in-place {
		display: inline-block;
		/* Beside its number from the first line on. */
		vertical-align: top;
		max-width: 100%;
		font-weight: 600;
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

	.end {
		margin-inline-start: 0.3em;
	}

	.pin {
		--board-max-height: 30dvh;
		margin-top: 0.4em;
	}
</style>
