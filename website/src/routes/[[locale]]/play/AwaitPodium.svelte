<script lang="ts">
	import { type Snippet, untrack } from 'svelte';
	import FeedbackSign from '$lib/feedback/FeedbackSign.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { getPlayerGame } from '$lib/question-types/common/player/game';
	import PlayerLayout from '$lib/question-types/common/player/PlayerLayout.svelte';
	import { podiumWait } from './podiumWait';

	/**
	 * Holds back a screen that gives away the player's final place until the
	 * podium on the host's screen gets to it.
	 */
	let {
		place,
		name,
		score,
		children
	}: {
		/** Counted from 0, the winner. */
		place: number;
		name: string;
		score: number;
		children: Snippet;
	} = $props();

	const code = getPlayerGame()?.code ?? '';
	let shown = $state(untrack(() => podiumWait(code, place, score)) === 0);

	$effect(() => {
		const timer = setTimeout(
			() => {
				shown = true;
			},
			podiumWait(code, place, score)
		);
		return () => clearTimeout(timer);
	});
</script>

{#if shown}
	{@render children()}
{:else}
	<PlayerLayout {name} {score} centered leaves>
		<FeedbackSign variant="look" captionMaxWidth="24ch">
			{m.look_at_screen()}
		</FeedbackSign>
	</PlayerLayout>
{/if}
