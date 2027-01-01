<script lang="ts">
	import type { Snippet } from 'svelte';
	import FeedbackSign from '$lib/feedback/FeedbackSign.svelte';
	import RecapCard from '$lib/feedback/recap/RecapCard.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import PlayerLayout from '$lib/question-types/common/player/PlayerLayout.svelte';

	// Laid out as the results are, so that only the sign changes when they come.
	let {
		name,
		score,
		questionText,
		answer
	}: {
		name: string;
		score: number;
		questionText: string;
		/** What the player answered. */
		answer: Snippet;
	} = $props();
</script>

<PlayerLayout {name} {score}>
	<div class="screen">
		<div class="group" data-keep="group" data-keep-by="top">
			<FeedbackSign variant="waiting-others" captionMaxWidth="16ch" compact>
				{m.waiting_players()}
			</FeedbackSign>
			<RecapCard verdict="Recorded" eyebrow={questionText} {answer} />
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
</style>
