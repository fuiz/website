<script lang="ts">
	import { shownAnswer } from '$lib/answers';
	import type { SlideView } from '$lib/client';
	import PinBoard from '$lib/game/PinBoard.svelte';
	import { formatSliderValue } from '$lib/game/sliderFormat';
	import { isPinOnTarget } from '$lib/question-types/pin/shared/correctness';
	import type { TextOrMedia } from '$lib/types';
	import { isolate } from '$lib/util';
	import AnswerTile from './AnswerTile.svelte';
	import OrderTiles from './OrderTiles.svelte';

	/**
	 * What the player answered, looking the same while waiting for the others as in the results.
	 * It is named as the control it was given with, so it is seen to come from there.
	 */
	let {
		slide,
		showAnswers
	}: {
		slide: Extract<SlideView, { phase: 'Open' | 'Results' }>;
		/** Whether the answers may be read on phones before the results. */
		showAnswers: boolean;
	} = $props();

	const own = $derived(slide.phase === 'Open' ? slide.task : slide.outcome);

	/** A choice, or nothing where the player has only seen its symbol so far. */
	function seen(choice: TextOrMedia | null | undefined, index: number) {
		return choice && (slide.phase === 'Results' || showAnswers)
			? shownAnswer(choice, index)
			: undefined;
	}
</script>

{#snippet words(texts: string[])}
	<span class="words" data-keep="mine">{texts.map(isolate).join(' · ')}</span>
{/snippet}
{#if own.kind === 'MultipleChoice'}
	{const contents = $derived(own.choices.map((choice) => (choice && 'content' in choice ? choice.content : choice)))}
	<ul role="list" class="tiles">
		{#each (own.given ?? []).toSorted((a, b) => a - b) as index (index)}
			<li><AnswerTile {index} answer={seen(contents[index], index)} mine /></li>
		{/each}
	</ul>
{:else if own.kind === 'Poll'}
	{#if own.given !== null}
		<AnswerTile index={own.given} answer={seen(own.choices[own.given], own.given)} mine />
	{/if}
{:else if own.kind === 'TypeAnswer'}
	<span class="words" data-keep="mine">{own.given}</span>
{:else if own.kind === 'Order'}
	{const shown = $derived(
		slide.phase === 'Results' && slide.outcome.kind === 'Order' ? slide.outcome.shown : own.items
	)}
	<OrderTiles items={own.given ?? []} {shown} mine />
{:else if own.kind === 'Slider'}
	{#if own.given !== null}
		<span class="words" data-keep="mine">{formatSliderValue(own.given, own.range, own.unit)}</span>
	{/if}
{:else if own.kind === 'Scale'}
	{const { given, points, labels } = $derived(own)}
	{const end = $derived(given === points[0] ? labels.low : given === points.at(-1) ? labels.high : null)}
	<span class="point" data-keep="point-{given}">{given}</span>
	{#if end}<bdi class="end">{end}</bdi>{/if}
{:else if own.kind === 'Pin'}
	{const target = $derived(slide.phase === 'Results' && slide.outcome.kind === 'Pin' ? slide.outcome.correct_area : null)}
	<div class="pin">
		<PinBoard
			media={slide.asked.media}
			myPin={own.given}
			shape={target}
			showShape={target !== null && !isPinOnTarget(own.given, target)}
			hug
		/>
	</div>
{:else if own.kind === 'FreeText' || own.kind === 'Ideas'}
	{@render words(own.given ?? [])}
{:else if own.kind === 'Votes'}
	{#each own.given ?? [] as picked (picked)}
		<p data-keep="idea-{picked}"><bdi>{own.ideas[picked]}</bdi></p>
	{/each}
{:else if own.ideas !== null}
	{@render words(own.ideas)}
{:else}
	{#each own.votes ?? [] as idea, index (index)}
		<p><bdi>{idea}</bdi></p>
	{/each}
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
