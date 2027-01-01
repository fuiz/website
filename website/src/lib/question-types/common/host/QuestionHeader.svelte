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
			<div data-keep="timer" data-appear><TimeLeft {timeLeft} {timeStarted} /></div>
		{/if}
	</div>
	<div class="text-slot">
		<TextBar text={questionText} />
	</div>
	{#if onnext && timeLeft === null && timeStarted === null}
		<div class="next" data-next data-keep="next" data-appear>
			<FancyButton onclick={onnext}>
				<span class="next-padding">{m.next()}</span>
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
		/* The question and the button are where the results have them, so neither jumps. */
		grid-template-rows: minmax(3.3em, auto);
		align-items: center;
		padding: 0.4em 0.6em;
	}

	.text-slot {
		grid-column: 2;
		min-width: 0;
		margin-block: -0.4em;
	}

	/* The same button as on the results; see TextBar. */
	.next {
		grid-column: 3;
		justify-self: end;
		margin-inline-start: 0.6em;
		font-size: calc(1.2em / var(--fit, 1));
		font-family: var(--alternative-font);
	}

	.next-padding {
		display: block;
		padding: 0.2em 0.4em;
	}

	.control {
		z-index: 1;
		justify-self: start;
		/* Read from the back of the room, so it stays this size when a long question gets
		   smaller. */
		font-size: calc(1.4em / var(--fit, 1));
		margin-inline-start: calc(-0.2em / 1.4);
	}

	/* A phone has no width to spare beside the question. */
	@media (max-width: 600px) {
		.header {
			grid-template-columns: 1fr auto;
			grid-template-rows: none;
			row-gap: calc(0.2em / var(--fit, 1));
			padding: 0.2em 0.4em;
		}

		.text-slot {
			grid-column: 1 / -1;
			grid-row: 2;
			margin-block: 0;
		}

		.control {
			font-size: calc(1.1em / var(--fit, 1));
			margin-inline-start: 0;
		}

		.next {
			grid-column: 2;
			font-size: calc(1em / var(--fit, 1));
		}
	}
</style>
