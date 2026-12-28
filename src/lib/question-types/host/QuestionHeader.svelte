<script lang="ts">
	import TextBar from '$lib/game/TextBar.svelte';
	import TimeLeft from '$lib/game/TimeLeft.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import FancyButton from '$lib/ui/FancyButton.svelte';

	let {
		questionText,
		timeLeft = null,
		timeStarted = null,
		onnext = undefined
	}: {
		questionText: string;
		timeLeft?: number | null;
		timeStarted?: number | null;
		/** With nothing timed, the slide waits for the host, who needs a button to move on. */
		onnext?: (() => void) | undefined;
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
	{#if onnext && timeLeft === null && timeStarted === null}
		<div class="next" data-next>
			<FancyButton onclick={onnext}>
				<div class="next-padding">{m.next()}</div>
			</FancyButton>
		</div>
	{/if}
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

	/* The same button as on the results; see TextBar. */
	.next {
		grid-column: 3;
		justify-self: end;
		margin-inline: 0.6em 0.2em;
		font-size: 1.2em;
		font-family: var(--alternative-font);
	}

	.next-padding {
		padding: 0.2em 0.4em;
	}

	.control {
		z-index: 1;
		justify-self: start;
	}
</style>
