<script lang="ts">
	import type { Snippet } from 'svelte';
	import FeedbackSign from '$lib/feedback/FeedbackSign.svelte';
	import RecapCard from '$lib/feedback/recap/RecapCard.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import PlayerLayout from '$lib/question-types/player/PlayerLayout.svelte';
	import Formatted from '$lib/text/Formatted.svelte';

	// The results screen for opinion slides. There is no right answer to react
	// to, so instead of a verdict the player gets their own answer back while the
	// room looks at everyone's on the host's screen.
	let {
		name,
		score,
		questionText,
		answered,
		answer
	}: {
		name: string;
		score: number;
		questionText: string;
		/** Whether the player answered before time ran out. */
		answered: boolean;
		/** What they answered. */
		answer?: string | Snippet;
	} = $props();

	let verdict = $derived(answered ? ('Recorded' as const) : ('Unanswered' as const));
</script>

<PlayerLayout {name} {score} pendingVerdict={verdict}>
	<div class="screen">
		<div class="group" data-keep="group" data-keep-by="top">
			<FeedbackSign variant={answered ? 'recorded' : 'time-up'} captionMaxWidth="16ch" compact>
				{answered ? m.answer_recorded() : m.unanswered()}
			</FeedbackSign>
			{#if answered}
				<RecapCard {verdict} eyebrow={questionText} {answer} />
			{:else if questionText}
				<div class="question" dir="auto"><Formatted text={questionText} /></div>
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

	.question {
		color: var(--on-surface-variant);
		text-align: center;
		overflow-wrap: anywhere;
		text-wrap: balance;
	}
</style>
