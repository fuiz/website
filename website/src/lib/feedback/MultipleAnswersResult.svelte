<script lang="ts">
	import { shownAnswer } from '$lib/answers';
	import { getRecap, type RecapVerdict } from '$lib/feedback/recap/context';
	import SmallPicture from '$lib/media/SmallPicture.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import {
		getMultipleAnswersReview,
		type McqAnswerStatus
	} from '$lib/question-types/mcq/shared/correctness';
	import PlayerLayout from '$lib/question-types/player/PlayerLayout.svelte';
	import Formatted from '$lib/text/Formatted.svelte';
	import type { AnswerResult, TextOrMedia } from '$lib/types';
	import Check from '~icons/ui/check';
	import Close from '~icons/ui/close';
	import FeedbackSign from './FeedbackSign.svelte';

	let {
		name,
		score,
		questionText,
		answers,
		results,
		answered,
		explanation
	}: {
		name: string;
		score: number;
		questionText: string;
		answers: (TextOrMedia | undefined)[];
		results: AnswerResult[];
		answered: number | number[];
		/** Why those are right, if the host wrote it down. */
		explanation?: string | undefined;
	} = $props();

	const recap = getRecap();
	const review = $derived(getMultipleAnswersReview(answered, results));

	const rows = $derived(
		answers.map((answer, index) => ({
			answer: answer && shownAnswer(answer, index),
			status: review.statuses[index] ?? 'avoided',
			correct: results[index]?.correct ?? false
		}))
	);

	// The recap's colours, so this screen, its dot, and the recap agree.
	const statusColor: Record<McqAnswerStatus, string> = {
		found: 'var(--correct)',
		missed: 'var(--on-surface-variant)',
		wrong: 'var(--incorrect)',
		avoided: 'var(--tertiary)'
	};

	const statusTag: Record<McqAnswerStatus, string> = {
		found: m.result_tag_found(),
		missed: m.result_tag_missed(),
		wrong: m.result_tag_wrong(),
		avoided: m.result_tag_avoided()
	};

	// A wrong pick takes away what a right one earns, so picking as many of each scores
	// nothing. The recap calls that incorrect, and so does this.
	const verdict: RecapVerdict = $derived(
		review.isPerfect ? 'Correct' : review.foundCount > review.wrongCount ? 'Partial' : 'Incorrect'
	);
</script>

<PlayerLayout {name} {score} pendingVerdict={verdict} celebrate={verdict === 'Correct'}>
	<div class={['review', { celebrate: verdict === 'Correct' }]}>
		<div class="group" data-keep="group" data-keep-by="top">
			<FeedbackSign
				variant={verdict === 'Correct'
					? 'correct'
					: verdict === 'Partial'
						? 'partial'
						: 'wrong'}
				onColour={verdict === 'Correct'}
				captionMaxWidth="16ch"
				compact
			>
				{#if verdict === 'Correct'}
					{m.thats_correct()}
				{:else if verdict === 'Partial'}
					{m.partly_correct()}
				{:else}
					{m.try_again()}
				{/if}
			</FeedbackSign>

			{#if questionText}
				<div class="question" data-keep="asked" data-appear dir="auto"><Formatted text={questionText} /></div>
			{/if}
			<ul class="list" data-spoken>
				<!-- In place, and not from the small answers before: a row as wide as the screen
				     would come in from beside it. -->
				{#each rows as row, index (index)}
					<li data-appear class={['row', row.status]} style:--c={statusColor[row.status]}>
						<div class="badge">
							{#if row.correct}<Check />{:else}<Close />{/if}
						</div>
						<span class="text" dir="auto">{#if row.answer?.media}<SmallPicture media={row.answer.media} />{:else}<Formatted text={row.answer?.text ?? ''} />{/if}</span>
						<span class="tag">{statusTag[row.status]}</span>
					</li>
				{/each}
			</ul>
			{#if review.foundCount > 0 && review.wrongCount > 0}
				<div class="question note" data-spoken data-appear>{m.wrong_pick_cancels()}</div>
			{/if}
			{#if explanation}
				<p class="why" dir="auto" data-spoken data-appear><Formatted text={explanation} /></p>
			{/if}
			{#if recap?.inTeam}
				<div class="question note">{m.first_answer_counts()}</div>
			{/if}
		</div>
	</div>
</PlayerLayout>

<style>
	.review {
		/* Smaller than on the other results, to leave room for the answers. */
		--sign-max: 5.5em;
		height: 100%;
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 1.25em;
		padding: 1em;
		overflow-y: auto;
	}

	.group {
		margin: auto 0;
		width: 100%;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.9em;
	}

	.celebrate .question {
		animation: question-on-colour 240ms 60ms both;
	}

	@keyframes question-on-colour {
		to {
			color: color-mix(in srgb, #fff 80%, transparent);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.celebrate .question {
			animation: none;
			color: color-mix(in srgb, #fff 80%, transparent);
		}
	}

	.question {
		color: var(--on-surface-variant);
		text-align: center;
		overflow-wrap: anywhere;
	}

	.why {
		width: min(30em, 100%);
		margin: 0;
		line-height: 1.4;
		text-align: center;
		text-wrap: balance;
		overflow-wrap: anywhere;
	}

	.note {
		font-size: 0.75em;
	}

	.list {
		width: min(30em, 100%);
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 0.5em;
		container-type: inline-size;
	}

	.row {
		display: flex;
		align-items: center;
		gap: 0.7em;
		padding: 0.6em 0.8em;
		border-radius: 0.8em;
		border: 0.15em solid color-mix(in srgb, var(--c) 55%, transparent);
		background: color-mix(in srgb, var(--c) 8%, var(--surface));
		/* The rows keep their own ground, so not the white of the words around them. */
		color: var(--on-surface);
	}

	.row.avoided {
		color: var(--on-surface-variant);
		border-style: dashed;
	}

	.row .text {
		flex: 1;
		min-width: 0;
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.row .tag {
		font-family: var(--alternative-font);
		font-size: 0.75em;
		font-weight: 600;
		/* The colours are tuned for fills, so as small text they go toward the text's. */
		color: color-mix(in srgb, var(--c) 55%, var(--on-surface));
		max-width: 7em;
		text-align: end;
	}

	/* With the text set very large, the answer gets the row to itself, and what came of it goes
	   under it. */
	@container (max-width: 15em) {
		.row {
			flex-wrap: wrap;
			row-gap: 0.2em;
		}

		.row .text {
			/* What the mark leaves of the row. */
			flex-basis: calc(100% - 2.4em);
		}

		.row .tag {
			flex-basis: 100%;
			max-width: none;
			/* In line with the answer: the mark and the gap, in this smaller size. */
			margin-inline-start: 3.2em;
			text-align: start;
		}
	}

	.badge {
		flex: none;
		width: 1.7em;
		height: 1.7em;
		border-radius: 0.5em;
		display: grid;
		place-items: center;
		background: var(--c);
		color: #fff;
	}

	/* This grey turns light in the dark, where a white tick would be lost on it. */
	.missed .badge {
		color: var(--surface);
	}

	.badge :global(svg) {
		width: 1.1em;
		height: 1.1em;
	}
</style>
