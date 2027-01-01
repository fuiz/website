<script lang="ts">
	import Recorded from '$lib/question-types/common/player/Recorded.svelte';
	import Result from '$lib/question-types/common/player/Result.svelte';
	import type { ResultProps } from '$lib/question-types/common/player/types';
	import PinBoard from '../shared/PinBoard.svelte';

	let { outcome, media, ...shared }: ResultProps<'Pin'> = $props();

	let { correct_area: target, given } = $derived(outcome);
</script>

{#if target}
	<!-- A wrong pin is shown against the target, so the target only gets
	     a board of its own when there is no pin. -->
	{#snippet pinTarget()}
		<div class="board">
			<PinBoard {media} shape={target} showShape hug />
		</div>
	{/snippet}
	<Result {...shared} correctAnswer={given === null ? pinTarget : undefined} />
{:else}
	<Recorded {...shared} />
{/if}

<style>
	.board {
		--board-max-height: 30dvh;
		margin-top: 0.4em;
	}
</style>
