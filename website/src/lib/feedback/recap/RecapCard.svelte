<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { ShownAnswer } from '$lib/answers';
	import { formatNumber } from '$lib/language/numbers';
	import SmallPicture from '$lib/media/SmallPicture.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import Formatted from '$lib/text/Formatted.svelte';
	import Card from '$lib/ui/Card.svelte';
	import { isolate } from '$lib/util';
	import type { RecapVerdict } from './context';
	import OrderReview from './OrderReview.svelte';
	import RecapDot from './RecapDot.svelte';
	import { type Choice, type PlacedItem, picks, placedIn, replyParts } from './replyParts';
	import { verdictLabel } from './verdict';

	/**
	 * What the player answered on one slide, set against what was right. The
	 * same card closes a wrong result, fills the recap view, and sits under the
	 * end-of-game grid.
	 *
	 * Answers come as text from the recap, or as a snippet from a result screen
	 * that can render them richer.
	 */
	let {
		verdict,
		answer,
		answeredBy,
		correctAnswer,
		explanation,
		choices,
		order,
		symbols,
		eyebrow,
		question,
		points,
		footer = false
	}: {
		verdict: RecapVerdict;
		/** Absent when the player gave no answer. */
		answer?: string | Snippet | null;
		/** The teammate whose answer it is, if not the player's own. */
		answeredBy?: string;
		/** Shown only when the player's answer was not it. */
		correctAnswer?: string | Snippet | null;
		/** Why that is right, where the host wrote it down. */
		explanation?: string | null;
		/** What there was to pick from, where several could be. */
		choices?: Choice[] | null;
		/** A wrong order, set against the right one. */
		order?: PlacedItem[] | undefined;
		/** The colours and symbols of its items. */
		symbols?: number[] | null;
		/** A quiet line above everything, like the question number. */
		eyebrow?: string;
		question?: string;
		/** Absent when the game hides scores. */
		points?: number | null;
		/** Ends the card with the verdict and points, for where no big sign says them. */
		footer?: boolean;
	} = $props();

	let showCorrect = $derived(
		correctAnswer !== undefined && correctAnswer !== null && verdict !== 'Correct'
	);

	let placedItems = $derived(
		order ??
			(verdict === 'Incorrect' && typeof answer === 'string' && typeof correctAnswer === 'string'
				? placedIn(answer, correctAnswer)
				: undefined)
	);

	let parts = $derived(
		typeof answer === 'string' && (verdict === 'Incorrect' || verdict === 'Partial')
			? replyParts(answer, typeof correctAnswer === 'string' ? correctAnswer : undefined, choices)
			: undefined
	);

	// Opinion slides score nothing, so points there would read as a miss.
	let shownPoints = $derived(verdict === 'Recorded' ? undefined : (points ?? undefined));
</script>

{#snippet piece({ text, media }: ShownAnswer)}{#if media}<SmallPicture {media} />{:else}<Formatted {text} />{/if}{/snippet}

{#snippet text(value: string | Snippet)}
	{#if typeof value === 'string'}
		{const picked = $derived(choices?.some(({ media }) => media) ? picks(value, choices) : undefined)}
		{#if picked}
			{#each picked as part, i (i)}{#if i}{part.media ? ' ' : ', '}{/if}{@render piece(part)}{/each}
		{:else}
			<Formatted text={value} />
		{/if}
	{:else}
		{@render value()}
	{/if}
{/snippet}

<Card class="recap-card" padding="0.7em 0.9em" gap="0.5em">
	{#if eyebrow || question}
		<div class="head" data-keep="asked" data-appear>
			{#if eyebrow}
				<div class="eyebrow" dir="auto"><Formatted text={eyebrow} compact /></div>
			{/if}
			{#if question}
				<div class="question" dir="auto"><Formatted text={question} /></div>
			{/if}
		</div>
	{/if}
	<!-- A missed slide has no answer to show, and some answers have no words,
	     like a pin on a picture; the verdict says enough for both. -->
	{#if placedItems}
		{#if answeredBy !== undefined}
			<div class="tag">{m.answer_from({ name: isolate(answeredBy) })}</div>
		{/if}
		<OrderReview items={placedItems} {symbols} />
	{:else if verdict !== 'Unanswered' && answer !== undefined && answer !== null}
		<div class="line">
			<RecapDot {verdict} label={verdictLabel(verdict)} />
			<div class="given" data-spoken>
				<div class="tag" data-keep="given" data-appear>
					{answeredBy === undefined
						? m.your_answer()
						: m.answer_from({ name: isolate(answeredBy) })}
				</div>
				<div class={['value', { struck: verdict === 'Incorrect' && !parts }]} dir="auto">
					{#if parts}
						{#each parts as part, i (i)}{#if part.wrong}<s class="struck">{@render piece(part)}</s>{:else}{@render piece(part)}{/if}{/each}
					{:else}
						{@render text(answer)}
					{/if}
				</div>
			</div>
		</div>
	{/if}
	{#if showCorrect && correctAnswer && !placedItems}
		<div class="line" data-appear>
			<RecapDot verdict="Correct" label={verdictLabel('Correct')} />
			<div class="given" data-spoken>
				<div class="tag">{m.correct_answer()}</div>
				<div class="value" dir="auto">{@render text(correctAnswer)}</div>
			</div>
		</div>
	{/if}
	{#if explanation}
		<p class="explanation" dir="auto" data-spoken data-appear><Formatted text={explanation} /></p>
	{/if}
	{#if footer}
		<div class={['footer', verdict.toLowerCase()]}>
			<span class="verdict">{verdictLabel(verdict)}</span>
			{#if shownPoints !== undefined}
				<span class="points">{m.points_earned({ count: shownPoints, shown: formatNumber(shownPoints) })}</span>
			{/if}
		</div>
	{/if}
</Card>

<style>
	/* Card clips its overflow, which would let a column parent squeeze it down
	   and cut off the answer; the parent scrolls instead. */
	:global(.card.recap-card.raised) {
		/* Nothing in it reaches the corners, and an answer on its way in is seen from the start. */
		overflow: visible;
		flex-shrink: 0;
		width: min(30em, 100%);
		box-sizing: border-box;
	}

	.head {
		display: flex;
		flex-direction: column;
		gap: 0.15em;
	}

	.eyebrow {
		font-size: 0.8em;
		color: var(--on-surface-variant);
		overflow-wrap: anywhere;
	}

	.question {
		font-weight: 600;
		line-height: 1.35;
		overflow-wrap: anywhere;
	}

	.line {
		display: flex;
		align-items: flex-start;
		gap: 0.6em;
		--dot-size: 1.1em;
	}

	/* Centres the dot on the label line above the answer. */
	.line > :global(.dot) {
		margin-block-start: 0.1em;
	}

	.given {
		flex: 1;
		min-width: 0;
	}

	.value {
		font-weight: 600;
		line-height: 1.3;
		overflow-wrap: anywhere;
	}

	.value > :global(p) {
		margin: 0;
	}

	/* Several accepted answers, one under the other. */
	.value > :global(p + p) {
		margin-block-start: 0.2em;
	}

	.explanation {
		margin: 0;
		line-height: 1.4;
		overflow-wrap: anywhere;
	}

	.struck {
		text-decoration: line-through;
		text-decoration-thickness: 0.08em;
		font-weight: 400;
	}

	.tag {
		font-size: 0.75em;
		color: var(--on-surface-variant);
	}

	.footer {
		display: flex;
		align-items: baseline;
		gap: 0.6em;
		padding-block-start: 0.5em;
		border-block-start: 1px solid var(--outline);
		font-size: 0.85em;
	}

	.verdict {
		font-weight: 700;
	}

	/* The verdict colours are tuned for fills; as small text they are pulled
	   toward the text colour until they read at 4.5:1 on the card in either
	   theme. */
	.correct .verdict {
		color: color-mix(in srgb, var(--correct) 55%, var(--on-surface));
	}

	.incorrect .verdict {
		color: color-mix(in srgb, var(--incorrect) 65%, var(--on-surface));
	}

	.points {
		margin-inline-start: auto;
		color: var(--on-surface-variant);
	}
</style>
