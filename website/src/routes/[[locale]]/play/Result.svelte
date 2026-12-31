<script lang="ts">
	import type { Snippet } from 'svelte';
	import FeedbackSign from '$lib/feedback/FeedbackSign.svelte';
	import { getRecap, type RecapVerdict } from '$lib/feedback/recap/context';
	import RecapCard from '$lib/feedback/recap/RecapCard.svelte';
	import type { PlacedItem } from '$lib/feedback/recap/replyParts';
	import * as m from '$lib/paraglide/messages.js';
	import PlayerLayout from '$lib/question-types/player/PlayerLayout.svelte';
	import Formatted from '$lib/text/Formatted.svelte';

	let {
		name,
		score,
		correct,
		questionText,
		answered,
		isExact = true,
		children,
		correctAnswer,
		order,
		symbols,
		explanation
	}: {
		name: string;
		score: number;
		correct: boolean;
		questionText: string;
		/** Whether the player answered before time ran out. */
		answered: boolean;
		/** Whether a right answer was right on the spot, and not only close enough to count. */
		isExact?: boolean;
		/** What the player answered. */
		children: Snippet;
		/** What would have been right, shown only when the player wasn't, or not quite. */
		correctAnswer?: Snippet;
		/** Both at once, for a wrong order. */
		order?: PlacedItem[] | undefined;
		/** The colours and symbols of its items. */
		symbols?: number[] | undefined;
		/** Why that is right, if the host wrote it down. */
		explanation?: string | undefined;
	} = $props();

	const recap = getRecap();
	let verdict: RecapVerdict = $derived(correct ? 'Correct' : answered ? 'Incorrect' : 'Unanswered');
</script>

<!-- The verdict leads. A right answer needs only a quiet reminder of what it
     was; a wrong one gets the card setting it against the right one. -->
<PlayerLayout {name} {score} pendingVerdict={verdict} celebrate={correct}>
	<!-- One group, centred: the sign, then what was answered. A right answer
	     needs only a quiet reminder; anything else gets the card, with the
	     question at its head. -->
	<div class={['screen', { celebrate: correct }]}>
		<div class="group" data-keep="group" data-keep-by="top">
			<FeedbackSign
				variant={correct ? 'correct' : answered ? 'wrong' : 'time-up'}
				onColour={correct}
				captionMaxWidth="16ch"
				compact
			>
				{#if correct}
					{m.thats_correct()}
				{:else if answered}
					{m.try_again()}
				{:else}
					{m.unanswered()}
				{/if}
			</FeedbackSign>
			{#if correct}
				<div class="quiet" data-spoken>
					<div class="tag" data-keep="given" data-appear>{m.your_answer()}</div>
					<div dir="auto">{@render children()}</div>
				</div>
				{#if !isExact && correctAnswer}
					<div class="quiet" data-spoken data-appear>
						<div class="tag">{m.correct_answer()}</div>
						<div dir="auto">{@render correctAnswer()}</div>
					</div>
				{/if}
				{#if explanation}
					<p class="quiet why" dir="auto" data-spoken data-appear><Formatted text={explanation} /></p>
				{/if}
			{:else}
				<RecapCard
					{verdict}
					eyebrow={questionText}
					answer={answered ? children : undefined}
					{correctAnswer}
					{order}
					{symbols}
					{explanation}
				/>
			{/if}
			{#if recap?.inTeam}
				<div class="tag">{m.first_answer_counts()}</div>
			{/if}
		</div>
	</div>
</PlayerLayout>

<style>
	.screen {
		height: 100%;
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		align-items: center;
		padding: 1em;
		overflow-y: auto;
	}

	.group {
		margin: auto 0;
		width: 100%;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 1.2em;
	}

	.quiet {
		/* A picture takes its size from here. */
		width: min(30em, 100%);
		text-align: center;
		overflow-wrap: anywhere;
	}

	.why {
		margin: 0;
		line-height: 1.4;
		text-wrap: balance;
	}

	.tag {
		font-size: 0.75em;
		text-align: center;
		color: var(--on-surface-variant);
	}

	/* On the flooded colour, alongside the words going white. */
	.celebrate .tag {
		animation: on-colour 240ms 60ms both;
	}

	@keyframes on-colour {
		to {
			color: color-mix(in srgb, #fff 80%, transparent);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.celebrate .tag {
			animation: none;
			color: color-mix(in srgb, #fff 80%, transparent);
		}
	}

	/* Its numbers and all, in the middle under the label. */
	.quiet :global(ol) {
		width: fit-content;
		margin: 0 auto;
		padding-inline-start: 1.4em;
		text-align: start;
	}
</style>
