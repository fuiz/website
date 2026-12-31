<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import Formatted from '$lib/text/Formatted.svelte';

	import FancyButton from '$lib/ui/FancyButton.svelte';
	import FitText from '$lib/ui/FitText.svelte';

	let {
		text,
		showNext = false,
		heading = false,
		fit = false,
		onnext
	}: {
		text: string;
		showNext?: boolean;
		heading?: boolean;
		/**
		 * Shrink long text to fit a share of the nearest size container: `--text-bar-width`
		 * (default all of it) by `--text-bar-height` (default 35cqh). Short text stays at full size.
		 */
		fit?: boolean;
		onnext?: () => void;
	} = $props();
</script>

<div class={['bar', { 'with-next': showNext, long: text.length > 80 }]}>
	<!-- The question can be in another language than the page, running the other way. -->
	<svelte:element
		this={text ? 'h2' : 'div'}
		class={['text', { heading, fit }]}
		data-keep={heading || !text ? undefined : 'question'}
		data-appear={heading || !text ? undefined : ''}
		dir="auto"
		data-spoken
	>
		{#if fit}
			<FitText {text} contained={false} />
		{:else}
			<Formatted {text} />
		{/if}
	</svelte:element>
	{#if showNext}
		<div class="next" data-next data-keep="next" data-appear>
			<FancyButton onclick={onnext}>
				<span class="next-padding">{m.next()}</span>
			</FancyButton>
		</div>
	{/if}
</div>

<style>
	.bar {
		display: flex;
		line-height: 1.5;
		align-items: center;
		justify-content: center;
		padding: 0.4em 0.6em;
		text-align: center;
	}

	/* The title is centered on the page, not on what the button leaves over, and gives up
	   that centering only once it needs the room. */
	.bar.with-next {
		display: grid;
		grid-template-columns: 1fr minmax(0, auto) 1fr;
	}

	.with-next .text {
		grid-column: 2;
	}

	.with-next .next {
		grid-column: 3;
		justify-self: end;
	}

	.text {
		flex: 1;
		margin: 0;
		font-size: 1.8em;
		font-weight: 500;
		word-break: break-word;
		text-wrap: balance;
	}

	/* Never larger than the regular size, down to about half of it. The width allows for
	   the bar's padding; em here is resolved against .text's own size. Running a line
	   over only makes the bar taller, so the estimate can be less cautious than for tiles. */
	.text.fit {
		--fit-advance: 0.5;
		--fit-slack: 0.5;
		--fit-width: calc(var(--text-bar-width, 100cqw) - 1em);
		--fit-height: var(--text-bar-height, 35cqh);
		--fit-min: 0.55em;
		--fit-max: 1em;
		--fit-line-height: 1.3;
	}

	.text.heading {
		font-family: var(--alternative-font);
	}

	.next {
		/* Where a long question makes the text smaller, the button stays as it was. */
		font-size: calc(1.2em / var(--fit, 1));
		font-family: var(--alternative-font);
		margin-inline-start: 0.6em;
	}

	.next-padding {
		display: block;
		/* Chinese may break after any character */
		white-space: nowrap;
		padding: 0.2em 0.4em;
	}

	@media (max-width: 600px) {
		.bar {
			padding: 0.2em 0.4em;
		}

		.text {
			font-size: 1.5em;
		}

		/* A long question goes under the button, as it does under the timer, for the full width. */
		.bar.with-next.long {
			grid-template-columns: minmax(0, 1fr);
			row-gap: calc(0.2em / var(--fit, 1));
		}

		.with-next.long > * {
			grid-column: 1;
		}

		.with-next.long .next {
			grid-row: 1;
		}

		/* A single long word fits beside the button. */
		.text.heading {
			font-size: min(1.5em, 7.5cqw);
		}

		.next {
			font-size: calc(1em / var(--fit, 1));
		}
	}
</style>
