<script lang="ts">
	import type { Snippet } from 'svelte';
	import { formatNumber } from '$lib/language/numbers';
	import * as m from '$lib/paraglide/messages.js';
	import { getLocale } from '$lib/paraglide/runtime';
	import {
		averageScore,
		formatAccuracy,
		headcount,
		outcomeTotals,
		overallAccuracy,
		playerRows,
		questionMaxima,
		questionRows,
		scoredQuestionCount
	} from '$lib/reports/reports';
	import type { ReportBody } from '$lib/storage';
	import Formatted from '$lib/text/Formatted.svelte';
	import { plainText } from '$lib/text/markup';
	import OutcomeBar from '$lib/ui/OutcomeBar.svelte';
	import ResultsGrid from '$lib/ui/ResultsGrid.svelte';
	import { isolate, toSorted } from '$lib/util';

	let {
		report,
		actions
	}: {
		report: ReportBody;
		/** What can be done with it, across from the numbers */
		actions?: Snippet;
	} = $props();

	// Not a sentence with an "and" in it, which Arabic would attach to a name in another script
	const comma = { ar: '، ', 'zh-cn': '、' }[getLocale() as string] ?? ', ';
	const list = (names: string[]) => names.map(isolate).join(comma);

	let rows = $derived(playerRows(report));
	let maxima = $derived(questionMaxima(report));
	let questions = $derived(questionRows(report));
	let anyScored = $derived(scoredQuestionCount(report) > 0);
	// Hardest first, then the opinion slides, which had nothing to get right.
	let ordered = $derived(
		toSorted(
			questions,
			(a, b) => Number(b.scored) - Number(a.scored) || (a.scored ? a.accuracy - b.accuracy : 0)
		)
	);
	let unanswered = $derived(outcomeTotals(report).unanswered);
	let titles = $derived(report.questions.map((q) => plainText(q.title)));
</script>

<div class="top">
<dl class="numbers">
	<div>
		<dt>{m.number_of_players()}</dt>
		<dd>{headcount(report)}</dd>
	</div>
	{#if anyScored}
		<div>
			<dt>{m.accuracy()}</dt>
			<dd>{formatAccuracy(overallAccuracy(report))}</dd>
		</div>
		<div>
			<dt>{m.average_score()}</dt>
			<dd>{formatNumber(averageScore(report))}</dd>
		</div>
	{/if}
</dl>
{@render actions?.()}
</div>

<div class="parts">
	<!-- What to go over again comes first -->
	<section>
		<div class="head">
			<h2>{m.questions_title()}</h2>
			{#if anyScored}<span class="hint">{m.sorted_by_hardest()}</span>{/if}
		</div>
		<ul class="questions">
			{#each ordered as question (question.index)}
				<li>
					<span class="q-num">{question.index + 1}</span>
					<span class="q-title" dir="auto"><Formatted text={question.title} compact /></span>
					{#if question.scored}
						<span class="q-accuracy">{formatAccuracy(question.accuracy)}</span>
						<span class="q-bar">
							<OutcomeBar
								correct={question.correct}
								wrong={question.wrong}
								unanswered={question.unanswered}
							/>
						</span>
					{:else}
						<span class="q-unscored">{m.points_none()}</span>
					{/if}
				</li>
			{/each}
		</ul>
	</section>

	{#if anyScored}
		<section>
			<div class="head">
				<h2>{m.section_players()}</h2>
				<!-- For the squares here and the bars of the questions -->
				<div class="legend">
					<span class="key"><i class="swatch correct"></i>{m.correct()}</span>
					<span class="key"><i class="swatch wrong"></i>{m.wrong()}</span>
					{#if unanswered > 0}
						<span class="key"><i class="swatch none"></i>{m.no_answer()}</span>
					{/if}
				</div>
			</div>
			<div class="grid">
				<ResultsGrid
					{rows}
					{maxima}
					questionTitles={titles}
					scored={questions.map((q) => q.scored)}
				/>
			</div>
		</section>
	{:else if !report.teams?.length && rows.length > 0}
		<!-- With nothing to win, everyone would share the first place with no points -->
		<section>
			<div class="head"><h2>{m.section_players()}</h2></div>
			<p class="names">{list(rows.map((row) => row.name))}</p>
		</section>
	{/if}

	{#if report.teams?.length}
		<section>
			<div class="head"><h2>{m.teams()}</h2></div>
			<ul class="teams">
				{#each report.teams as [team, members], index (index)}
					<li>
						<span class="team" dir="auto">{team}</span>
						<span class="members">{list(members)}</span>
					</li>
				{/each}
			</ul>
		</section>
	{/if}
</div>

<style>
	.top {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.9em 1em;
		margin: 0.7em 0 1.1em;
	}

	.numbers {
		display: flex;
		flex-wrap: wrap;
		gap: 0.6em 2.6em;
		margin: 0;
	}

	.numbers > div {
		display: flex;
		flex-direction: column-reverse;
	}

	dt {
		font-size: 0.85em;
		color: var(--on-surface-variant);
	}

	dd {
		margin: 0;
		font-family: var(--alternative-font);
		font-weight: 700;
		font-size: 1.9em;
		line-height: 1.15;
		font-variant-numeric: tabular-nums;
	}

	/* Beside each other where both have room */
	.parts {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 24em), 1fr));
		align-items: start;
		gap: 0.8em;
	}

	section {
		box-sizing: border-box;
		min-width: 0;
		padding: 1em 1.1em 1.2em;
		border-radius: 0.7em;
		background: var(--surface-raised);
		box-shadow: var(--raised-shadow);
	}

	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: 0 1em;
		margin-bottom: 0.9em;
	}

	h2 {
		margin: 0;
		font-family: var(--alternative-font);
		font-size: 1.2em;
		line-height: 1.2;
	}

	.hint,
	.legend {
		font-size: 0.8em;
		/* Not faded: the swatches have to match the bars. */
		color: var(--on-surface-variant);
	}

	.questions,
	.teams {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
	}

	.questions {
		gap: 1em;
	}

	.questions li {
		display: grid;
		grid-template-columns: 1.4em minmax(0, 1fr) auto;
		align-items: baseline;
		gap: 0.35em 0.4em;
	}

	.q-num {
		opacity: 0.7;
		font-variant-numeric: tabular-nums;
	}

	.q-title {
		overflow-wrap: anywhere;
		line-height: 1.3;
	}

	.q-bar {
		grid-column: 2 / -1;
	}

	.q-accuracy {
		padding-inline-start: 0.6em;
		font-variant-numeric: tabular-nums;
		font-weight: 700;
	}

	.q-unscored {
		font-size: 0.85em;
		opacity: 0.7;
	}

	/* The names and points as large as the questions */
	.grid {
		font-size: 1.2em;
	}

	.teams {
		gap: 0.6em;
	}

	.teams li {
		display: flex;
		flex-wrap: wrap;
		gap: 0 0.6em;
		line-height: 1.3;
		overflow-wrap: anywhere;
	}

	.names {
		margin: 0;
		overflow-wrap: anywhere;
	}

	.team {
		font-weight: 600;
	}

	.members {
		color: var(--on-surface-variant);
	}

	.legend {
		display: flex;
		flex-wrap: wrap;
		gap: 0 0.8em;
	}

	.key {
		display: flex;
		align-items: center;
		gap: 0.3em;
	}

	.swatch {
		width: 0.7em;
		height: 0.7em;
		border-radius: 0.15em;
		/* The colours are what this says, so they stay when printed or in forced colors. */
		forced-color-adjust: none;
		print-color-adjust: exact;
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

	@media print {
		.parts {
			display: block;
		}

		section {
			padding-inline: 0;
			box-shadow: none;
		}

		.questions li,
		.teams li {
			break-inside: avoid;
		}
	}
</style>
