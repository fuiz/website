<script lang="ts">
	import TextBar from '$lib/game/TextBar.svelte';
	import TimeLeft from '$lib/game/TimeLeft.svelte';

	let {
		questionText,
		timeLeft = null,
		timeStarted = null
	}: {
		questionText: string;
		timeLeft?: number | null;
		timeStarted?: number | null;
	} = $props();
</script>

<div class="header">
	<div class="control">
		{#if timeLeft !== null && timeStarted !== null}
			<TimeLeft {timeLeft} {timeStarted} />
		{/if}
	</div>
	<div class="text-slot">
		<TextBar text={questionText} />
	</div>
</div>

<style>
	.header {
		display: grid;
		/* Centered on the page, not on what the timer leaves over, until the text needs
		   the room. */
		grid-template-columns: 1fr minmax(0, auto) 1fr;
		align-items: center;
		padding: 0 0.4em;
	}

	.text-slot {
		grid-column: 2;
		min-width: 0;
	}

	.control {
		z-index: 1;
		justify-self: start;
	}
</style>
