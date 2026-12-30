<script lang="ts">
	import HelpLink from '$lib/help/HelpLink.svelte';
	import HelpPage from '$lib/help/HelpPage.svelte';
	import { formatNumber as points } from '$lib/numbers';
	import * as m from '$lib/paraglide/messages.js';
</script>

<HelpPage slug="points" description="How many points an answer is worth, and how to change it.">
	<h2 id="faster-answers-earn-more">Faster answers earn more</h2>
	<p>
		A right answer at once earns {points(1000)} points. A right answer at the last moment earns half. With
		30 seconds to answer:
	</p>
	<div class="shown bars">
		{#each [[0, 1000], [15, 750], [30, 500]] as [seconds, earned] (seconds)}
			<span class="when">{seconds} s</span>
			<span class="bar" style:--share="{earned / 10}%"><span>{points(earned)}</span></span>
		{/each}
	</div>
	<p>
		To give every right answer the same points, turn off <b>{m.speed_counts()}</b> in the settings of
		the game. It is also off with <b>{m.unlimited_time()}</b>.
	</p>

	<h2 id="change-the-points-of-a-question">Change the points of a question</h2>
	<p>
		In the editor, set <b>{m.points()}</b> to double, regular, half or none. The question then earns up
		to {points(2000)}, {points(1000)}, {points(500)} or 0 points.
	</p>

	<h2 id="more-than-one-right-answer">More than one right answer</h2>
	<p>
		Set <b>{m.answer_mode()}</b> to <b>{m.multiple_answers()}</b>. {m.help_answer_mode({}, { locale: 'en' })} Each wrong answer takes one part away. With two right answers, finding
		only one earns half.
	</p>

	<h2 id="questions-without-points">Questions without points</h2>
	<p>
		Polls, scales, word clouds and other questions about opinions have no right answer. They earn no
		points.
	</p>

	<h2 id="players-with-the-same-score">Players with the same score</h2>
	<p>
		Players with the same score share a place. If two players are first, the next player is third.
	</p>
</HelpPage>

<style>
	.shown.bars {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-items: center;
		gap: 0.6em 0.9em;
		padding: 1.2em;
		font-variant-numeric: tabular-nums;
	}

	.when {
		text-align: end;
	}

	.bar {
		box-sizing: border-box;
		width: var(--share);
		padding: 0.25em 0.7em;
		border-radius: 0.4em;
		background: var(--correct);
		color: #fff;
		font-weight: 700;
		text-align: end;
	}
</style>
