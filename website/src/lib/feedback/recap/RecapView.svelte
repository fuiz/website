<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import Formatted from '$lib/text/Formatted.svelte';
	import FancyButton from '$lib/ui/FancyButton.svelte';
	import IconButton from '$lib/ui/IconButton.svelte';
	import ChevronLeft from '~icons/ui/chevron-left';
	import ChevronRight from '~icons/ui/chevron-right';
	import type { RecapEntry } from './context';
	import RecapCard from './RecapCard.svelte';

	/**
	 * A finished slide, shown in place of the game while the strip above stays
	 * put. The arrows step through the others; the player leaves with the
	 * button, or the game takes them back when its next screen arrives.
	 */
	let {
		entry,
		previous,
		next,
		onview,
		onback
	}: {
		entry: RecapEntry;
		previous?: RecapEntry;
		next?: RecapEntry;
		onview: (index: number) => void;
		onback: () => void;
	} = $props();

	let heading = $state<HTMLElement>();

	// The game's screen just gave way to this one; say so to a screen reader by
	// moving there. Stepping on, the arrow keeps the focus for the next step, until it
	// has nowhere left to go.
	$effect(() => {
		void entry.index;
		const arrow = document.activeElement?.closest<HTMLButtonElement>('.nav button');
		if (!arrow || arrow.disabled) heading?.focus();
	});
</script>

<div class="view">
	<div class="nav">
		<IconButton
			alt={m.prev_slide()}
			disabled={previous === undefined}
			onclick={() => previous && onview(previous.index)}
			padding="0.5em"
		>
			<ChevronLeft height="1.4em" width="1.4em" />
		</IconButton>
		<div class="eyebrow">{m.question_number({ number: entry.number })}</div>
		<IconButton
			alt={m.next_slide()}
			disabled={next === undefined}
			onclick={() => next && onview(next.index)}
			padding="0.5em"
		>
			<ChevronRight height="1.4em" width="1.4em" />
		</IconButton>
	</div>
	<div class="body">
		<h2 class="question" data-spoken dir="auto" tabindex="-1" bind:this={heading}><Formatted text={entry.question} /></h2>
		<RecapCard
			verdict={entry.verdict}
			answer={entry.answer}
			answeredBy={entry.answered_by}
			correctAnswer={entry.correct_answer}
			explanation={entry.explanation}
			choices={entry.choices}
			symbols={entry.symbols}
			points={entry.graded ? entry.points : undefined}
			footer
		/>
	</div>
	<div class="back">
		<FancyButton palette="ghost" onclick={onback}>
			<span class="back-label">{m.back_to_game()}</span>
		</FancyButton>
	</div>
</div>

<style>
	/* One group in the middle of the screen, the way back right under the card
	   rather than across a tablet's worth of empty space. */
	.view {
		height: 100%;
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		justify-content: safe center;
		padding: 0.5em 1em 1em;
		gap: 1em;
		overflow-y: auto;
		animation: appear var(--appear) var(--ease-out);
	}

	@keyframes appear {
		from {
			opacity: 0;
		}
	}

	.nav {
		display: flex;
		align-items: center;
		justify-content: space-between;
		width: min(30em, 100%);
		margin: -0.3em auto;
	}

	/* Larger to hit, with the arrows still in line with the card below. */
	.nav > :global(:first-child) {
		margin-inline-start: -0.3em;
	}

	.nav > :global(:last-child) {
		margin-inline-end: -0.3em;
	}

	/* Previous sits on the right in a right-to-left language, so its arrow
	   points right. */
	.nav:dir(rtl) :global(svg) {
		transform: scaleX(-1);
	}

	.eyebrow {
		font-size: 0.8em;
		color: var(--on-surface-variant);
	}

	.body {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.8em;
	}

	.question {
		margin: 0;
		font-size: 1.3em;
		font-weight: 600;
		line-height: 1.35;
		text-align: center;
		max-width: 30em;
		overflow-wrap: anywhere;
	}

	.question:focus {
		outline: none;
	}

	.back {
		width: min(30em, 100%);
		margin: 0 auto;
	}

	.back-label {
		display: block;
		padding: 0.2em 0.6em;
	}
</style>
