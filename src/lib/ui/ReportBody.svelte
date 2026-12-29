<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import { getLocale } from '$lib/paraglide/runtime';
	import {
		averageScore,
		formatAccuracy,
		hardestQuestion,
		overallAccuracy,
		playerRows,
		questionMaxima,
		questionRows,
		scoredQuestionCount
	} from '$lib/reports';
	import type { ReportBody } from '$lib/storage';
	import OutcomeBar from '$lib/ui/OutcomeBar.svelte';
	import ResultsGrid from '$lib/ui/ResultsGrid.svelte';
	import SectionLabel from '$lib/ui/SectionLabel.svelte';
	import { toSorted } from '$lib/util';
	import Groups from '~icons/material-symbols/groups-outline';
	import Scoreboard from '~icons/material-symbols/scoreboard-outline';
	import Target from '~icons/material-symbols/target';
	import TrendingDown from '~icons/material-symbols/trending-down';

	let { report }: { report: ReportBody } = $props();

	let rows = $derived(playerRows(report));
	let maxima = $derived(questionMaxima(report));
	let questions = $derived(questionRows(report));
	let hardest = $derived(hardestQuestion(report));
	let anyScored = $derived(scoredQuestionCount(report) > 0);
	// Hardest first, then the opinion slides, which had nothing to get right.
	let ordered = $derived(
		toSorted(
			questions,
			(a, b) => Number(b.scored) - Number(a.scored) || (a.scored ? a.accuracy - b.accuracy : 0)
		)
	);
	let titles = $derived(report.questions.map((q) => q.title));
</script>

<div class="metrics">
	<div class="metric">
		<span class="metric-label"><Groups height="1em" width="1em" />{m.number_of_players()}</span>
		<span class="metric-value">{report.playerCount}</span>
	</div>
	<div class="metric">
		<span class="metric-label"><Target height="1em" width="1em" />{m.accuracy()}</span>
		<span class="metric-value">{formatAccuracy(overallAccuracy(report))}</span>
	</div>
	<div class="metric">
		<span class="metric-label"><Scoreboard height="1em" width="1em" />{m.average_score()}</span>
		<span class="metric-value">
			{anyScored ? averageScore(report).toLocaleString(getLocale()) : '—'}
		</span>
	</div>
	<div class="metric">
		<span class="metric-label"><TrendingDown height="1em" width="1em" />{m.hardest_question()}</span>
		<span class="metric-value">
			{hardest ? m.question_number({ number: hardest.index + 1 }) : '—'}
		</span>
	</div>
</div>

<SectionLabel as="h3" --section-label-margin="1.2em 0 0.4em">{m.scores()}</SectionLabel>
<ResultsGrid {rows} {maxima} questionTitles={titles} scored={questions.map((q) => q.scored)} />

<SectionLabel as="h3" --section-label-margin="1.2em 0 0.4em">
	{m.questions_title()}
	{#snippet trailing()}
		{#if anyScored}<span class="hint">{m.sorted_by_hardest()}</span>{/if}
	{/snippet}
</SectionLabel>
<div class="questions">
	{#each ordered as question (question.index)}
		<div class="question">
			<span class="q-num">{question.index + 1}</span>
			<span class="q-title" dir="auto">{question.title}</span>
			{#if question.scored}
				<span class="q-bar">
					<OutcomeBar
						correct={question.correct}
						wrong={question.wrong}
						unanswered={question.unanswered}
					/>
				</span>
				<span class="q-accuracy">{formatAccuracy(question.accuracy)}</span>
			{:else}
				<span class="q-unscored">{m.points_none()}</span>
			{/if}
		</div>
	{/each}
</div>
{#if anyScored}
<div class="legend">
	<span class="key"><i class="swatch correct"></i>{m.correct()}</span>
	<span class="key"><i class="swatch wrong"></i>{m.wrong()}</span>
	<span class="key"><i class="swatch none"></i>{m.no_answer()}</span>
</div>
{/if}

<style>
	.metrics {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 0.4em;
		/* Top margin so the component does not sit flush against whatever precedes it,
		   the report page puts its action buttons directly above. Adjacent-sibling margins
		   collapse, so a caller adding its own spacing will not double this. */
		margin-top: 0.8em;
		margin-bottom: 0.8em;
	}

	.metric {
		display: flex;
		flex-direction: column;
		background: var(--surface-container);
		color: var(--on-surface-variant);
		border-radius: 0.7em;
		padding: 0.5em 0.7em;
	}

	.metric-label {
		display: flex;
		align-items: center;
		gap: 0.3em;
		font-size: 0.7em;
		opacity: 0.8;
	}

	.metric-label :global(svg) {
		flex: none;
	}

	/* Two rows of two, so no tile is left alone on a line or too narrow for its value. */
	@media (max-width: 40em) {
		.metrics {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	.metric-value {
		font-family: var(--alternative-font);
		font-weight: 800;
		font-size: 1.2em;
		line-height: 1.3;
		overflow-wrap: anywhere;
		font-variant-numeric: tabular-nums;
	}

	/* "Question 14" on one line */
	@media (max-width: 21em) {
		.metric {
			padding-inline: 0.5em;
		}

		.metric-value {
			font-size: 1em;
		}
	}

	.hint {
		text-transform: none;
		letter-spacing: 0;
		font-weight: 400;
	}

	.questions {
		display: flex;
		flex-direction: column;
		gap: 0.5em;
	}

	.question {
		display: flex;
		align-items: center;
		gap: 0.5em;
		font-size: 0.85em;
	}

	.q-num {
		min-width: 1.5em;
		opacity: 0.5;
		font-variant-numeric: tabular-nums;
	}

	.q-title {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
		line-height: 1.3;
	}

	.q-bar {
		width: min(35%, 10em);
		flex: 0 0 auto;
	}

	.q-accuracy {
		/* Wide enough for "100%"; see .run-acc on the quiz overview. */
		min-width: 4.5ch;
		text-align: end;
		font-variant-numeric: tabular-nums;
		font-weight: 700;
	}

	.q-unscored {
		flex: none;
		opacity: 0.7;
	}

	/* The question gets the width on a phone, with its bar below. */
	@media (max-width: 40em) {
		.questions {
			gap: 0.8em;
		}

		.question {
			display: grid;
			grid-template-columns: auto minmax(0, 1fr) auto;
			align-items: baseline;
			row-gap: 0.35em;
		}

		.q-bar {
			grid-column: 2 / -1;
			grid-row: 2;
			width: auto;
		}
	}

	.legend {
		display: flex;
		gap: 0.8em;
		margin-top: 0.5em;
		font-size: 0.7em;
		/* Not faded as a whole: the swatches have to match the bars. */
		color: var(--on-surface-variant);
	}

	.key {
		display: flex;
		align-items: center;
		gap: 0.3em;
	}

	.swatch {
		width: 0.6em;
		height: 0.6em;
		border-radius: 0.15em;
	}

	.swatch.correct {
		background: var(--correct);
	}

	.swatch.wrong {
		background: var(--incorrect);
	}

	.swatch.none {
		background: color-mix(in srgb, var(--on-surface) 20%, transparent);
	}

	/* The colours are what this says, so they stay when printed or in forced colors. */
	.swatch {
		forced-color-adjust: none;
		print-color-adjust: exact;
	}

	@media print {
		.question {
			break-inside: avoid;
		}
	}
</style>
