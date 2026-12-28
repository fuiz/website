<script lang="ts">
	import type { Snippet } from 'svelte';
	import FeedbackSign from '$lib/feedback/FeedbackSign.svelte';
	import { placeShownAt } from '$lib/game/podium';
	import * as m from '$lib/paraglide/messages.js';
	import PlayerLayout from '$lib/question-types/player/PlayerLayout.svelte';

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

	let shown = $state(false);

	$effect(() => {
		const timer = setTimeout(
			() => {
				shown = true;
			},
			placeShownAt(place, score)
		);
		return () => clearTimeout(timer);
	});
</script>

{#if shown}
	{@render children()}
{:else}
	<PlayerLayout {name} {score} centered>
		<FeedbackSign variant="look" captionMaxWidth="24ch">
			{m.look_at_screen()}
		</FeedbackSign>
	</PlayerLayout>
{/if}
