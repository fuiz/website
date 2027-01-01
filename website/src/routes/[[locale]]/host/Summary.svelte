<script lang="ts">
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import { carryOver } from '$lib/animation/carryOver.svelte';
	import ErrorMessage from '$lib/feedback/ErrorMessage.svelte';
	import TypicalPage from '$lib/layout/TypicalPage.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime';
	import type { FuizOrigin } from '$lib/quiz/fuizOrigin';
	import { addIds } from '$lib/quiz/ids';
	import { playBackendReadyIdConfig } from '$lib/quiz/startGame';
	import { wholeQuiz } from '$lib/quiz/wholeQuiz';
	import { downloadResponses, downloadResults } from '$lib/reports/reportFiles';
	import { hasResponses, headcount, pivotResponses, questionRows } from '$lib/reports/reports';
	import { addReport, loadDatabase, type ReportBody, type ReportId } from '$lib/storage';
	import Formatted from '$lib/text/Formatted.svelte';
	import { type FuizConfig, type FuizOptions, getPointsAwarded, getTitle } from '$lib/types';
	import Card from '$lib/ui/Card.svelte';
	import FancyButton from '$lib/ui/FancyButton.svelte';
	import SectionLabel from '$lib/ui/SectionLabel.svelte';
	import Bookmark from '~icons/ui/bookmark';
	import CorrectMark from '~icons/ui/check';
	import Check from '~icons/ui/check-circle';
	import Download from '~icons/ui/download';
	import GroupsOutline from '~icons/ui/people';
	import Repeat from '~icons/ui/repeat';
	import Warning from '~icons/ui/warning';
	import { gameEnd } from './answersSoFar';

	let {
		stats,
		player_count,
		config,
		options,
		results,
		team_mapping = {},
		code,
		capturedResponses = {},
		origin
	}: {
		stats: [number, number][];
		player_count: number;
		config: FuizConfig;
		options: FuizOptions;
		results: { [k: string]: number[] };
		team_mapping?: { [k: string]: string[] };
		code?: string;
		/** What each slide's responders said, gathered as the game ran. */
		capturedResponses?: Record<number, { name: string; answer: string }[]>;
		origin?: FuizOrigin;
	} = $props();

	let hasResults = $derived(Object.keys(results).length > 0);

	// Captured once so the saved report records when the game actually ended, not when the
	// host got around to pressing save.
	// Nor when they refreshed this page.
	const gameCode = untrack(() => code);
	const ended = gameCode === undefined ? undefined : gameEnd.load(gameCode);
	const playedAt = ended?.playedAt ?? Date.now();
	if (gameCode !== undefined && ended === undefined) gameEnd.save(gameCode, { playedAt });

	const title = $derived(config.title.trim() || m.untitled());

	// In team mode the scoreboard is keyed by team, but answers are always keyed
	// by the individual who typed them, so the roster has to come from the team
	// rosters rather than from `results` or every team would show up as a blank row.
	let roster = $derived(
		Object.keys(team_mapping).length > 0 ? Object.values(team_mapping).flat() : Object.keys(results)
	);

	let responses = $derived(pivotResponses(config.slides.length, capturedResponses, roster));

	/** How many answered a question and got it wrong. The game counts whoever left it empty among
	 *  them. Unknown in a team game, where it is teams that are counted. */
	function wrongAnswers(index: number, correct: number): number | undefined {
		if (Object.keys(team_mapping).length > 0) return undefined;
		const given = capturedResponses[index]?.filter(({ answer }) => answer !== '');
		return given && Math.max(0, given.length - correct);
	}

	let report: ReportBody = $derived({
		title,
		playedAt,
		gameCode: code,
		fuizUniqueId: origin?.uniqueId,
		fuizVersionId: origin?.versionId,
		playerCount: player_count,
		questions: config.slides.map((slide, index) => {
			const [correct, missed] = stats.at(index) ?? [0, 0];
			const wrong = Math.min(missed, wrongAnswers(index, correct) ?? missed);
			return { title: getTitle(slide), correct, wrong, pointsAwarded: getPointsAwarded(slide) };
		}),
		results: Object.entries(results),
		teams: Object.keys(team_mapping).length > 0 ? Object.entries(team_mapping) : undefined,
		responses: responses.length > 0 ? responses : undefined
	});

	// The same figures as in the saved report. In a team game, `player_count` is how many teams
	// there were, while everyone answers for themselves.
	let people = $derived(headcount(report));
	let rows = $derived(questionRows(report));

	let saveState = $state<'unsaved' | 'saving' | 'saved'>(
		ended?.savedId === undefined ? 'unsaved' : 'saved'
	);
	let savedId = $state<ReportId | undefined>(ended?.savedId);
	let justSaved = false;
	let saveError = $state('');

	let saved = $derived(saveState === 'saved' && savedId !== undefined);

	// Saving takes a button away, and the ones under it move up to its place.
	let actions = $state<HTMLElement>();
	carryOver(
		() => saved,
		() => 'summary',
		() => actions
	);
	/** For how long a press may still have been meant for the button that was there before. */
	const MOVED_MS = 600;
	let savedAt = Number.NEGATIVE_INFINITY;

	async function save() {
		saveState = 'saving';
		saveError = '';
		try {
			const database = await loadDatabase();
			savedId = await addReport(report, database);
			if (gameCode !== undefined) gameEnd.save(gameCode, { playedAt, savedId });
			justSaved = true;
			savedAt = performance.now();
			saveState = 'saved';
		} catch (error) {
			console.error('Failed to save report', error);
			saveError = m.save_report_failed();
			saveState = 'unsaved';
		}
	}

	let restarting = $state(false);
	let restartError = $state('');

	async function playAgain() {
		if (performance.now() - savedAt < MOVED_MS) return;
		restarting = true;
		const whole = code === undefined ? undefined : wholeQuiz.of(code, config.slides.length);
		restartError =
			(await playBackendReadyIdConfig(whole ? addIds(whole) : config, options, origin)) ?? '';
		restarting = false;
	}
</script>

<TypicalPage centered>
	<div id="summary">
		<div id="game">
			<h1 dir="auto" data-spoken>{title}</h1>
			<div class="players">
				{m.number_of_players()}: {people}{report.teams ? ` · ${m.teams()}: ${player_count}` : ''}
			</div>
		</div>
		<!--
			The actions come first in the source so that on a phone, where the panes
			collapse into one column, the host meets "save this" before scrolling a
			long question list. On a wide screen they move to the right-hand pane.
		-->
		<aside id="actions" bind:this={actions}>
			{#if hasResults}
				{#if saved}
					<div class="notice">
						<Check class="ok-icon" height="1.1em" width="1.1em" />
						<div>
							<div class="title" data-spoken>{m.report_saved()}</div>
							<!-- The button that had the focus is gone. -->
							<a
								class="link"
								{@attach (link) => {
									if (justSaved) link.focus();
								}}
								href={resolve(localizeHref(`/reports/${savedId}`))}>
								{m.view_report()}
							</a>
						</div>
					</div>
				{:else}
					<div class="notice unsaved">
						<Warning class="warn-icon" height="1.1em" width="1.1em" />
						<div>
							<div class="title" data-spoken>{m.report_unsaved_title()}</div>
							<div class="detail" role={saveError ? 'alert' : undefined}>
								{saveError || m.report_unsaved_detail()}
							</div>
						</div>
					</div>
					<FancyButton onclick={save} disabled={saveState === 'saving'}>
						<span class="action">
							<Bookmark height="1.1em" width="1.1em" />
							{m.save_report()}
						</span>
					</FancyButton>
				{/if}
			{/if}

			<div data-keep="again">
			<FancyButton
				palette={hasResults && !saved ? 'secondary' : undefined}
				onclick={playAgain}
				disabled={restarting}
			>
				<span class="action">
					<Repeat height="1.1em" width="1.1em" />
					{m.play_again()}
				</span>
			</FancyButton>
			</div>
			{#if restartError}
				<div role="alert"><ErrorMessage errorMessage={restartError} /></div>
			{/if}

			{#if hasResults}
				<div class="export" data-keep="export">
				<SectionLabel --section-label-margin="0.5em 0 0" --section-label-padding="0 0.2em">
					{m.export_title()}
				</SectionLabel>
				<FancyButton
					palette="secondary"
					onclick={() => downloadResults(report)}
				>
					<span class="action">
						<Download height="1.1em" width="1.1em" />
						{m.download_results()}
					</span>
				</FancyButton>
				{#if hasResponses(report)}
					<FancyButton
						palette="secondary"
						onclick={() => downloadResponses(report)}
					>
						<span class="action">
							<Download height="1.1em" width="1.1em" />
							{m.download_responses()}
						</span>
					</FancyButton>
				{/if}
				</div>
			{/if}
		</aside>

		<div id="lines">
			{#each config.slides as slide, index (slide.id)}
				{const { correct, wrong, unanswered, scored } = $derived(rows[index])}
				{const responded = $derived(capturedResponses[index]?.length)}
				<div class="line">
					<div class="label">
						<SectionLabel as="span">{m.question_number({ number: index + 1 })}</SectionLabel>
						{#if scored}
							<span
								class="score"
								title="{correct} {m.correct()} · {wrong} {m.wrong()}{unanswered > 0 ? ` · ${unanswered} ${m.no_answer()}` : ''}"
							>
								<CorrectMark height="0.8em" title={m.correct()} />
								{correct}/{player_count}
							</span>
						{:else if responded !== undefined}
							<!-- Nothing was right or wrong here, so the tally counts who spoke up. -->
							<span class="score neutral" title={m.responses()}>
								<GroupsOutline height="1em" width="1em" aria-hidden="true" />
								{responded}/{people}
							</span>
						{/if}
					</div>
					<Card padding="0.5em 0.7em"><span class="question-title"><bdi><Formatted text={getTitle(slide)} compact /></bdi></span></Card>
				</div>
			{/each}
		</div>
	</div>
</TypicalPage>

<style>
	/*
	 * One column on a phone, two panes once there is room: the question list on
	 * the left, the actions ranged down the right. The second pane only appears
	 * above the breakpoint, so the phone layout stays a single full-width column.
	 */
	#summary {
		flex: 1;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-content: start;
		margin: 0 auto;
		gap: 0.8em;
		width: 100%;
		max-width: min(50ch, 90vw);
		padding: 0.4em;
		box-sizing: border-box;
		animation: appear var(--appear) var(--ease-out);
	}

	@keyframes appear {
		from {
			opacity: 0;
		}
	}

	@media (width >= 52em) {
		#summary {
			grid-template-columns: minmax(0, 1fr) 21ch;
			align-items: start;
			max-width: min(78ch, 95vw);
			gap: 1.2em;
		}

		#game {
			grid-column: 1 / -1;
		}

		#lines {
			grid-column: 1;
			grid-row: 2;
		}

		#actions {
			grid-column: 2;
			grid-row: 2;
			/* The question list is the long thing here, so the actions follow it down. */
			position: sticky;
			top: calc(var(--safe-top) + 0.5em);
		}
	}

	#game {
		padding: 0 0.3em;
	}

	h1 {
		margin: 0;
		font-family: var(--alternative-font);
		font-size: 1.6em;
		line-height: 1.25;
		overflow-wrap: anywhere;
	}

	.players {
		color: var(--on-surface-variant);
	}

	#actions,
	.export {
		display: flex;
		flex-direction: column;
		gap: 0.4em;
	}

	#actions {
		font-size: 0.9em;
	}

	/*
	 * Deliberately not filled with `--primary-container`: the Save button sits
	 * directly beneath it in its own red, and two stacked reds read as two
	 * competing alarms rather than one message and its answer. The icon carries
	 * the attention, the button carries the urgency.
	 */
	.notice {
		display: flex;
		align-items: flex-start;
		gap: 0.45em;
		border-radius: 0.7em;
		padding: 0.55em 0.7em;
		background: var(--surface-container);
	}

	.notice :global(.warn-icon),
	.notice :global(.ok-icon) {
		flex: 0 0 auto;
		margin-top: 0.1em;
	}

	.notice :global(.warn-icon) {
		color: var(--primary-ink);
	}

	.link {
		display: inline-block;
	}

	.title {
		display: flex;
		align-items: center;
		gap: 0.35em;
		font-weight: 700;
		font-size: 0.9em;
	}

	.detail {
		font-size: 0.75em;
		opacity: 0.85;
		line-height: 1.45;
	}

	.link {
		font-size: 0.8em;
		font-weight: 500;
		color: inherit;
	}

	.action {
		padding: 0 0.3em;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.4em;
	}

	#lines {
		display: flex;
		flex-direction: column;
		gap: 0.8em;
	}

	.line {
		display: flex;
		flex-direction: column;
		gap: 0.2em;
	}

	/* Pure layout: the eyebrow's own typography comes from .section-label. */
	.label {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: 0.5em;
		padding: 0 0.3em;
	}

	.score {
		display: inline-flex;
		align-items: center;
		gap: 0.35em;
		white-space: nowrap;
		font-size: 0.75em;
		padding: 0.15em 0.5em;
		border-radius: 999px;
		background: var(--on-surface);
		color: var(--surface);
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}

	/* The tick has room around it in its own picture */
	.score:not(.neutral) > :global(svg) {
		margin-inline-start: -0.15em;
	}

	/* A response count isn't a score, so it gets a light fill instead of the score's
	   solid one. */
	.score.neutral {
		background: var(--surface-container-high);
		color: inherit;
		font-weight: 600;
	}

	.question-title {
		font-weight: 600;
		overflow-wrap: anywhere;
	}
</style>
