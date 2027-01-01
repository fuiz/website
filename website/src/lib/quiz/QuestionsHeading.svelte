<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import Visibility from '~icons/ui/eye';
	import VisibilityOff from '~icons/ui/eye-off';

	/** The line above the questions of a quiz, where the answers are shown and hidden. */
	let {
		count,
		withAnswers,
		showAnswers = $bindable()
	}: {
		count: number;
		/** Opinion questions and slides of text have no answers to show */
		withAnswers: boolean;
		showAnswers: boolean;
	} = $props();
</script>

<div class="slides-toolbar">
	<h2 class="questions-heading">
		{m.questions_title()} <span class="count">({count})</span>
	</h2>
	{#if withAnswers}
	<button
		type="button"
		class="reveal-toggle"
		onclick={() => (showAnswers = !showAnswers)}
	>
		{#if showAnswers}
			<VisibilityOff height="1.1em" width="1.1em" />
		{:else}
			<Visibility height="1.1em" width="1.1em" />
		{/if}
		{showAnswers ? m.hide_answers() : m.show_answers()}
	</button>
	{/if}
</div>

<style>
	.slides-toolbar {
		flex-wrap: wrap;
		display: flex;
		align-items: center;
		gap: 0 0.4em;
		justify-content: space-between;
	}

	/* a quiet text button: the heading row stays uncluttered */
	.reveal-toggle {
		font: inherit;
		background: none;
		color: inherit;
		border: none;
		border-radius: 0.5em;
		padding: 0.35em 0.6em;
		cursor: pointer;
		display: inline-flex;
		align-items: center;
		gap: 0.4em;
		opacity: 0.8;
		white-space: nowrap;
		margin-inline: auto -0.6em;
		transition:
			background var(--quick) var(--ease-out),
			opacity var(--quick) var(--ease-out);
	}

	.reveal-toggle:where(:hover, :focus-visible) {
		background: var(--hover);
		opacity: 1;
	}

	.questions-heading {
		margin: 0;
		font-family: var(--alternative-font);
		font-size: 1.2em;
	}

	.questions-heading .count {
		opacity: 0.6;
		font-weight: 400;
	}

	.reveal-toggle:focus-visible {
		outline: 2px solid var(--primary-ink);
		outline-offset: 1px;
	}

	@media print {
		.reveal-toggle {
			display: none;
		}

		.questions-heading {
			break-after: avoid;
		}
	}
</style>
