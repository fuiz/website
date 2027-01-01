<script lang="ts">
	import { online } from 'svelte/reactivity/window';
	import { afterNavigate, goto, invalidate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import ConfirmationDialog from '$lib/feedback/ConfirmationDialog.svelte';
	import EmptyState from '$lib/feedback/EmptyState.svelte';
	import MissingQuiz from '$lib/feedback/MissingQuiz.svelte';
	import StorageBlocked from '$lib/feedback/StorageBlocked.svelte';
	import { dateFormatter } from '$lib/language/dates';
	import TypicalPage from '$lib/layout/TypicalPage.svelte';
	import MediaContainer from '$lib/media/MediaContainer.svelte';
	import Crumbs from '$lib/navigation/Crumbs.svelte';
	import { openedFrom } from '$lib/navigation/listPlace';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime';
	import { lintProblemMessages } from '$lib/question-types/common/lintMessages';
	import { canPractice } from '$lib/question-types/slides';
	import { downloadFuiz } from '$lib/quiz/downloadFuiz';
	import { addIds } from '$lib/quiz/ids';
	import { shareAndCopyURL } from '$lib/quiz/shareFuiz';
	import { formatAccuracy, headcount, outcomeTotals, overallAccuracy } from '$lib/reports/reports';
	import { deleteCreation, loadLocalOnly } from '$lib/storage';
	import { galleryCache } from '$lib/storage/galleryCache';
	import type { IdlessFullFuizConfig } from '$lib/types';
	import Card from '$lib/ui/Card.svelte';
	import CopyOutcome from '$lib/ui/CopyOutcome.svelte';
	import FancyButton from '$lib/ui/FancyButton.svelte';
	import OutcomeBar from '$lib/ui/OutcomeBar.svelte';
	import type { OverflowItem } from '$lib/ui/OverflowMenu.svelte';
	import OverflowMenu from '$lib/ui/OverflowMenu.svelte';
	import QuietButton from '$lib/ui/QuietButton.svelte';
	import SectionLabel from '$lib/ui/SectionLabel.svelte';
	import { isolate } from '$lib/util';
	import Bars from '~icons/ui/bars';
	import DeleteOutline from '~icons/ui/bin';
	import Download from '~icons/ui/download';
	import Dumbbell from '~icons/ui/dumbbell';
	import Publish from '~icons/ui/paper-plane';
	import Edit from '~icons/ui/pencil';
	import Groups from '~icons/ui/people';
	import Slideshow from '~icons/ui/screen-play';
	import Share from '~icons/ui/share';

	let { data } = $props();

	let id = $derived(parseInt(page.params.id ?? '', 10));

	const dateFormat = dateFormatter({ dateStyle: 'medium' });
	const timeFormat = dateFormatter({
		dateStyle: 'medium',
		timeStyle: 'short'
	});

	let deleteDialog = $state<ConfirmationDialog>();
	let pageTitle = $derived(
		data.quiz ? data.quiz.fuiz.config.title.trim() || m.untitled() : m.create_title()
	);

	/** What went wrong just now */
	let failure = $state<string>();

	async function download(config: IdlessFullFuizConfig) {
		failure = undefined;
		try {
			await downloadFuiz(config);
		} catch (error) {
			console.error('Failed to download', error);
			failure = m.download_failed();
		}
	}

	/** It may have been edited, played or deleted in another tab in the meantime. */
	function catchUp() {
		if (document.visibilityState === 'visible') invalidate('fuiz:quiz');
	}

	let fromList = false;
	afterNavigate((navigation) => {
		fromList = openedFrom('/[[locale]]/create', navigation);
	});

	async function remove() {
		failure = undefined;
		try {
			// Without waiting for the network: the create page's sync deletes it from a backup
			await deleteCreation(id, await loadLocalOnly());
		} catch (error) {
			console.error('Failed to delete', error);
			failure = m.delete_failed();
			return;
		}
		// so the create page, shown again from what it last read, doesn't flash it back
		if (galleryCache.status) {
			galleryCache.status.creations = galleryCache.status.creations.filter((c) => c.id !== id);
		}
		// To the list as it was left, with what was searched for in it
		if (fromList) {
			history.back();
			return;
		}
		// so that going back doesn't lead to a quiz that is gone
		await goto(resolve(localizeHref('/create')), { replaceState: true });
	}

	let outcome = $state<CopyOutcome>();
	let menuWrap = $state<HTMLDivElement>();

	/** The menu closes on click, so copying needs its own confirmation. */
	function share(config: IdlessFullFuizConfig) {
		outcome?.during(shareAndCopyURL(config));
	}

	/** Without a connection there are no games and no links */
	let isOffline = $derived(online.current === false);

	function menuItems(config: IdlessFullFuizConfig): OverflowItem[] {
		const offline = isOffline ? { disabled: true, hint: m.offline() } : {};
		return [
			{ label: m.share(), icon: Share, onclick: () => share(config), ...offline },
			...(data.showPublish
				? [
						{
							label: m.publish(),
							icon: Publish,
							onclick: () => goto(resolve(localizeHref(`/publish?id=${id}`))),
							...offline
						}
					]
				: []),
			{ label: m.download(), icon: Download, onclick: () => download(config) },
			{
				label: m.delete_confirm(),
				icon: DeleteOutline,
				danger: true,
				onclick: () => deleteDialog?.open()
			}
		];
	}
</script>

<svelte:document onvisibilitychange={catchUp} />

<svelte:head>
	<title>{pageTitle}</title>
	<meta property="og:title" content={pageTitle} />
</svelte:head>

{#if data.blocked}
	<StorageBlocked />
{:else if !data.quiz}
	<MissingQuiz />
{:else}
	{const { fuiz, media, reports } = $derived(data.quiz)}
	{const problems = $derived(lintProblemMessages(addIds(fuiz.config)))}
	<TypicalPage>
		{#snippet bar()}
			<Crumbs
				parent={m.your_quizzes()}
				href={resolve(localizeHref('/create'))}
				title={pageTitle}
			/>
		{/snippet}
		<div class="wrapper">
			<div class="split">
				<aside class="panel">
					<div class="panel-thumb" data-transition="cover">
						<MediaContainer {media} fit="cover" />
					</div>
					<div class="panel-head">
						<div class="panel-meta">
							{m.slides_count({ count: fuiz.config.slides.length })}
							· <time datetime={new Date(fuiz.lastEdited).toISOString()}>
								{m.edited_on({ date: dateFormat.format(fuiz.lastEdited) })}
							</time>
						</div>
						<div class="menu-wrap" bind:this={menuWrap}>
							<OverflowMenu
								id="quiz-options"
								label={m.options()}
								items={menuItems(fuiz.config)}
							/>
							<CopyOutcome bind:this={outcome} source={menuWrap} />
						</div>
					</div>
					{#if failure}
						<p class="failure" role="alert">{failure}</p>
					{/if}
					<div class="panel-actions">
						<FancyButton onclick={() => goto(resolve(localizeHref(`/quiz/${id}/edit`)))}>
							<span class="action"><Edit height="1.1em" width="1.1em" /> {m.edit()}</span>
						</FancyButton>
						<FancyButton
							palette="secondary"
							disabled={problems !== undefined || isOffline}
							onclick={() => goto(resolve(localizeHref(`/quiz/${id}/host`)))}
						>
							<span class="action"><Slideshow height="1.1em" width="1.1em" /> {m.host()}</span>
						</FancyButton>
						{#if isOffline}<p class="problem">{m.offline()}</p>{/if}
						{#if problems === undefined && canPractice(fuiz.config)}
							<QuietButton onclick={() => goto(resolve(localizeHref(`/quiz/${id}/practice`)))}>
								<Dumbbell height="1.2em" width="1.2em" aria-hidden="true" /> {m.practice()}
							</QuietButton>
						{/if}
					</div>
					{#if problems}
						<!-- One is enough to say why; editing the quiz shows them all. -->
						<p class="problem">{problems[0]}</p>
					{/if}
				</aside>

				<div class="history">
					<SectionLabel as="h2" --section-label-margin="0 0 0.5em">
						{reports.length
							? m.reports_count({ count: reports.length })
							: m.reports()}
					</SectionLabel>
					{#if reports.length}
						<ol class="runs">
							{#each reports as [reportId, report] (reportId)}
								{const t = $derived(outcomeTotals(report))}
								<li>
									<Card
										href={resolve(localizeHref(`/reports/${reportId}`))}
										padding="0.5em 0.6em"
										class="run"
									>
										<time class="run-when" datetime={new Date(report.playedAt).toISOString()}>
											{timeFormat.format(report.playedAt)}
										</time>
										<span class="run-players" title={m.number_of_players()}>
											<span class="sr-only">{m.number_of_players()}:</span>
											<Groups height="1.1em" width="1.1em" />
											{headcount(report)}
										</span>
										<span class="run-bar">
											<OutcomeBar
												correct={t.correct}
												wrong={t.wrong}
												unanswered={t.unanswered}
											/>
										</span>
										<span class="run-acc">{formatAccuracy(overallAccuracy(report))}</span>
									</Card>
								</li>
							{/each}
						</ol>
					{:else}
						<div class="never">
							<EmptyState icon={Bars} title={m.not_hosted_yet()} detail={m.not_hosted_yet_detail()} />
						</div>
					{/if}
				</div>
			</div>
		</div>
	</TypicalPage>

	<ConfirmationDialog
		bind:this={deleteDialog}
		title={m.delete_forever()}
		message={m.delete_quiz_message({ title: isolate(pageTitle) })}
		choices={[{ text: m.delete_confirm(), onchoose: remove }]}
	/>
{/if}

<style>
	.wrapper {
		padding-block: 0.6em 1em;
	}

	.split {
		display: grid;
		grid-template-columns: 18em minmax(0, 1fr);
		gap: 2.4em;
	}

	@media (max-width: 700px) {
		.split {
			grid-template-columns: minmax(0, 1fr);
			gap: 2em;
		}

		/* The buttons stay in sight below it on a short screen. */
		.panel-thumb {
			max-height: 40vh;
			width: 100%;
		}
	}

	.panel-thumb {
		/* MediaContainer is `position: absolute; inset: 0`, so it needs a positioned
		   ancestor or it escapes and fills the viewport. */
		position: relative;
		aspect-ratio: 16 / 10;
		border-radius: 0.5em;
		overflow: hidden;
		background: var(--surface-container);
		margin-bottom: 0.6em;
	}

	.panel-head {
		display: flex;
		align-items: center;
		gap: 0.3em;
		margin-bottom: 0.4em;
	}

	.menu-wrap {
		flex: 0 0 auto;
	}

	.panel-meta {
		flex: 1;
		min-width: 0;
		font-size: 0.8em;
		opacity: 0.75;
	}

	.panel-actions {
		display: flex;
		flex-direction: column;
		gap: 0.3em;
		font-size: 0.9em;
	}

	.problem {
		margin: 0.5em 0 0;
		font-size: 0.8em;
		text-align: center;
		opacity: 0.75;
	}

	.failure {
		margin: 0 0 0.6em;
		font-size: 0.8em;
		color: var(--danger);
	}

	.action {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.4em;
		padding: 0 0.3em;
	}


	.runs {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 0.3em;
	}

	.runs :global(.run) {
		flex-direction: row;
		align-items: center;
		gap: 0.7em;
		font-size: 0.8em;
	}

	.run-when {
		flex: 1;
		font-weight: 500;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.run-players {
		display: flex;
		align-items: center;
		gap: 0.25em;
		opacity: 0.7;
		font-variant-numeric: tabular-nums;
	}

	.run-bar {
		width: 6em;
		flex: 0 0 auto;
	}

	.run-acc {
		/* min- not a fixed width: "100%" needs ~4.4ch, so 3.5ch let the text spill
		   out of the box and sit on the row's padding. */
		min-width: 4.5ch;
		text-align: end;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}

	.never {
		font-size: 0.85em;
	}

	@media (max-width: 480px) {
		.run-bar {
			display: none;
		}
	}
</style>
