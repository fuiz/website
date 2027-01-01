<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import PinBoard from '$lib/question-types/pin/shared/PinBoard.svelte';
	import type { PinSlide } from '$lib/types';

	let { slide }: { slide: PinSlide } = $props();
</script>

{#if slide.correct_area}
	<div class="picture">
		<PinBoard media={slide.media} shape={slide.correct_area} showShape hug />
	</div>
{:else}
	<div class="note">{m.opinion_no_correct()}</div>
{/if}

<style>
	.picture {
		--board-max-height: 11em;
		margin-top: 0.4em;
	}

	.note {
		font-size: 0.8em;
		font-style: italic;
		opacity: 0.65;
	}
</style>
