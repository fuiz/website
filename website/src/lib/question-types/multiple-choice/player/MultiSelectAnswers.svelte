<script lang="ts">
	import { SvelteSet } from 'svelte/reactivity';
	import { fade, fly } from 'svelte/transition';
	import { shownAnswer } from '$lib/answers';
	import AnswerFace from '$lib/game/AnswerFace.svelte';
	import PictureAnswer from '$lib/game/PictureAnswer.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { getLook } from '$lib/presentation.svelte';
	import { draftPicks, keepDraft } from '$lib/question-types/common/player/draft';
	import { ignoreDoubleTaps } from '$lib/question-types/common/player/earlyTaps';
	import { symbolFor } from '$lib/symbols';
	import type { TextOrMedia } from '$lib/types';
	import FancyButton from '$lib/ui/FancyButton.svelte';
	import { fitMetrics } from '$lib/ui/FitText.svelte';
	import Check from '~icons/ui/check';

	let {
		questionText,
		answers,
		showAnswers,
		onsubmit
	}: {
		questionText: string;
		answers: (TextOrMedia | null | undefined)[];
		showAnswers: boolean;
		onsubmit?: (answers: number[]) => void;
	} = $props();

	const look = getLook();

	// svelte-ignore state_referenced_locally
	const draft = keepDraft('MultipleChoice', questionText);
	// svelte-ignore state_referenced_locally
	const selectedIndices = new SvelteSet<number>(draftPicks(draft.read(), answers.length));
	$effect(() => draft.write([...selectedIndices]));
	let count = $derived(selectedIndices.size);
	let shown = $derived(
		answers.map((answer, i) => (showAnswers && answer ? shownAnswer(answer, i) : undefined))
	);
	let texts = $derived(shown.map((answer) => answer?.text));
	let pictures = $derived(shown.some((answer) => answer?.media));
	let fit = $derived(
		fitMetrics(shown.flatMap((answer) => (answer && !answer.media ? [answer.text] : [])))
	);
	// In a team, a player reads only some of the answers and knows the rest by their symbols.
	let mixed = $derived(texts.some(Boolean) && !texts.every(Boolean));

	function toggleIndex(index: number) {
		if (selectedIndices.has(index)) selectedIndices.delete(index);
		else selectedIndices.add(index);
	}

	function submit() {
		if (onsubmit && count > 0) onsubmit([...selectedIndices]);
	}
</script>

<div class={['root', { icons: !showAnswers }]}>
	<div class="grid-wrap">
		<div class={['grid', { 'icon-grid': !showAnswers, mixed, pictures }]} {@attach ignoreDoubleTaps}>
			{#each shown as answer, index (index)}
				{const symbol = $derived(symbolFor(look.symbols, index))}
				<div class="choice" data-keep="answer-{index}">
				{#snippet checkbox()}
					<span class={['checkbox', { checked: selectedIndices.has(index) }]}>
						{#if selectedIndices.has(index)}
							<Check height="1em" width="1em" />
						{/if}
					</span>
				{/snippet}
				<FancyButton
					palette={index}
					height="100%"
					pressed={selectedIndices.has(index)}
					onclick={() => toggleIndex(index)}
				>
					{#if answer?.media}
						<PictureAnswer {index} media={answer.media} fill {checkbox} />
					{:else if answer?.text}
						<AnswerFace {index} text={answer.text} {fit} {checkbox} />
					{:else}
						<span class="tile" data-spoken>
							<span class={['checkbox corner', { checked: selectedIndices.has(index) }]}>
								{#if selectedIndices.has(index)}
									<Check height="1em" width="1em" />
								{/if}
							</span>
							<span class="tile-icon">
								<symbol.icon title={symbol.label()} height="100%" width="100%" />
							</span>
						</span>
					{/if}
				</FancyButton>
				</div>
			{/each}
		</div>
	</div>
	<div class="dock">
		<div class="dock-content">
		{#if count === 0}
			<div class="hint" data-spoken in:fly={{ y: 8, duration: 150 }}>{m.select_all_that_apply()}</div>
		{:else}
			<div class="bar" in:fade={{ duration: 150 }}>
				<div class="pulse">
					<FancyButton onclick={submit}>
						<span class="bar-label">{m.submit()}</span>
					</FancyButton>
				</div>
			</div>
		{/if}
		</div>
	</div>
</div>

<style>
	.root {
		flex: 1;
		display: flex;
		flex-direction: column;
	}

	.grid-wrap {
		flex: 1;
		container-type: inline-size;
		font-size: 1.1em;
	}

	/* Rows share the height equally; when the longest answer needs more than its share,
	   all rows grow to match and the grid runs past its box rather than squeezing it. */
	.grid {
		grid-template-columns: repeat(2, minmax(0, 1fr));
		min-height: 100%;
		display: grid;
		gap: 0.2em;
		padding: 0.2em;
		box-sizing: border-box;
		grid-auto-rows: minmax(2.5em, 1fr);
	}

	.grid.pictures {
		grid-auto-rows: minmax(6.5em, 1fr);
	}

	/* A symbol fits a tile of any size, so with some of those the tiles share the screen and
	   never run past it. */
	.grid.mixed {
		height: 100%;
		min-height: 0;
		grid-auto-rows: minmax(0, 1fr);
		/* Nor can a tile grow with its text here, so long text gets smaller. */
		--fit-min: 0.6em;
	}

	.grid-wrap:has(.mixed) {
		container-type: size;
		min-height: 7em;
	}

	/* An odd one out takes the whole row rather than leaving a hole beside it. */
	.grid > :global(:last-child:nth-child(odd)) {
		grid-column: 1 / -1;
	}

	/* Three share the screen evenly, so none looks like the one to pick. */
	.grid:not(.icon-grid):has(> :global(:nth-child(3):last-child)) {
		grid-template-columns: minmax(0, 1fr);
	}

	@container (width <= 40ch) {
		.grid:not(.mixed, .pictures) {
			grid-template-columns: 1fr;
		}

		.grid.icon-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	/* On its side with the text set large, a phone would show one answer at a time. */
	@media (max-height: 20rem) and (min-width: 25rem) and (min-aspect-ratio: 3 / 2) {
		.grid:not(.icon-grid, :has(> :global(:nth-child(3):last-child))) {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	.grid.icon-grid {
		height: 100%;
		grid-auto-rows: minmax(0, 1fr);
		gap: 0.8em;
		padding: 0.8em;
	}

	/* Three share the screen evenly, so none looks like the one to pick. */
	.grid.icon-grid:has(> :global(:nth-child(3):last-child)) {
		grid-template-columns: minmax(0, 1fr);
	}

	.grid.icon-grid > :global(:nth-child(3):last-child) {
		grid-column: auto;
	}

	@media (orientation: landscape) {
		.grid.icon-grid:has(> :global(:nth-child(3):last-child)) {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}

	/* The icons fill the screen but never add to its height. */
	.icons .grid-wrap {
		container-type: size;
	}

	.checkbox {
		flex: none;
		display: flex;
		align-items: center;
		justify-content: center;
		height: 1.5em;
		width: 1.5em;
		border-radius: 0.3em;
		border: 0.15em solid rgba(255, 255, 255, 0.85);
		background: rgba(255, 255, 255, 0.15);
		box-sizing: border-box;
	}

	.checkbox.checked {
		background: #ffffff;
		color: var(--btn-deep);
	}

	.tile {
		position: relative;
		height: 100%;
		width: 100%;
		display: flex;
		align-items: center;
		justify-content: center;
		box-sizing: border-box;
	}

	.tile-icon {
		display: flex;
		width: 60%;
		height: 60%;
	}

	.checkbox.corner {
		position: absolute;
		top: 0.3em;
		inset-inline-start: 0.3em;
	}

	/* In sight below answers that run past the screen, as sending is easily missed there. */
	.dock {
		flex: none;
		position: sticky;
		bottom: 0;
		z-index: 1;
	}

	/* Covers what scrolls by under it. */
	.dock-content {
		background: var(--surface);
		box-sizing: border-box;
		padding: 0.2em;
		/* As tall as the button, so the answers stay put when it comes. */
		min-height: 3.7em;
		display: flex;
		align-items: center;
		justify-content: center;
	}

	/* Where the browser can tell, only while something does. */
	@supports (container-type: scroll-state) {
		.dock {
			container-type: scroll-state;
		}

		.dock-content {
			background: none;
		}

		@container scroll-state(stuck: bottom) {
			.dock-content {
				background: var(--surface);
			}
		}
	}

	.icons .dock-content {
		padding: 0 0.88em 0.6em;
	}

	.hint {
		font-weight: 500;
		opacity: 0.75;
		padding: 0.6em;
	}

	.bar {
		width: 100%;
		font-size: 1.15em;
	}

	/* Once, as it comes: sending is easily missed, but going on would only hurry whoever is
	   still choosing. */
	.pulse {
		border-radius: 0.8em;
		animation: pulse 900ms 200ms ease-out;
	}

	@keyframes pulse {
		from {
			box-shadow: 0 0 0 0 color-mix(in srgb, var(--primary) 45%, transparent);
		}
		to {
			box-shadow: 0 0 0 0.6em transparent;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.pulse {
			animation: none;
		}
	}

	.bar-label {
		display: block;
		text-align: center;
		font-weight: 700;
		/* The same height in every script. */
		line-height: 1.26;
		padding: 0.3em 0.6em;
	}
</style>
