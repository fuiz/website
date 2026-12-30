<script lang="ts">
	import { untrack } from 'svelte';
	import { afterNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { dateFormatter } from '$lib/dates';
	import ConfirmationDialog from '$lib/feedback/ConfirmationDialog.svelte';
	import ErrorPage from '$lib/feedback/ErrorPage.svelte';
	import Loading from '$lib/feedback/Loading.svelte';
	import StorageBlocked from '$lib/feedback/StorageBlocked.svelte';
	import TypicalPage from '$lib/layout/TypicalPage.svelte';
	import { openedFrom } from '$lib/listPlace';
	import BackLink from '$lib/navigation/BackLink.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime';
	import { downloadResponses, downloadResults } from '$lib/reportFiles';
	import { hasResponses } from '$lib/reports';
	import { deleteReport, loadLocalOnly } from '$lib/storage';
	import FancyButton from '$lib/ui/FancyButton.svelte';
	import ReportBody from '$lib/ui/ReportBody.svelte';
	import Delete from '~icons/ui/bin';
	import Download from '~icons/ui/download';
	import Quiz from '~icons/ui/question-cards';
	import Warning from '~icons/ui/warning';
	import ReportTitle from './ReportTitle.svelte';

	let { data } = $props();

	let id = $derived(parseInt(page.params.id ?? '', 10));

	const dateFormat = dateFormatter({
		dateStyle: 'medium',
		timeStyle: 'short'
	});

	let deleteDialog = $state<ConfirmationDialog>();

	const known = $derived(data.report.read);
	let pageTitle = $state<string>(
		untrack(() =>
			known instanceof Promise || !known || known === 'blocked' ? m.reports() : known.report.title
		)
	);
	// Before what is awaited below shows it, in a field that changes it
	const titled = async (reading: typeof known) => {
		const loaded = await reading;
		if (loaded && loaded !== 'blocked') pageTitle = loaded.report.title;
		return loaded;
	};

	let deleteFailed = $state(false);

	let fromList = false;
	afterNavigate((navigation) => {
		fromList = openedFrom('/[[locale]]/reports', navigation);
	});

	async function remove() {
		deleteFailed = false;
		try {
			// Without waiting for the network: the list's sync deletes it from a backup
			await deleteReport(id, await loadLocalOnly());
		} catch (error) {
			console.error('Failed to delete', error);
			deleteFailed = true;
			return;
		}
		// To the list as it was left, with what was searched for in it
		if (fromList) {
			history.back();
			return;
		}
		// so that going back doesn't lead to a report that is gone
		await goto(resolve(localizeHref('/reports')), { replaceState: true });
	}
</script>

<svelte:head>
	<title>{pageTitle.trim() || m.untitled()}</title>
	<meta property="og:title" content={pageTitle.trim() || m.untitled()} />
</svelte:head>

{#snippet missing()}
	<ErrorPage
		title={m.missing_report()}
		detail={m.missing_report_detail()}
		action={{ label: m.all_reports(), href: resolve(localizeHref('/reports')) }}
	/>
{/snippet}

{#if Number.isNaN(id)}
	{@render missing()}
{:else}
	{#await known instanceof Promise ? titled(known) : known}
		<Loading />
	{:then loaded}
		{#if loaded === 'blocked'}
			<StorageBlocked />
		{:else if !loaded}
			{@render missing()}
		{:else}
			{const { report, origin } = $derived(loaded)}
			{const drifted =
				$derived(origin !== undefined &&
				report.fuizVersionId !== undefined &&
				origin.versionId !== report.fuizVersionId)}

			<TypicalPage>
				<div class="wrapper">
					<nav><BackLink href={resolve(localizeHref('/reports'))}>{m.all_reports()}</BackLink></nav>
					<h1 class="sr-only">{pageTitle.trim() || m.untitled()}</h1>
					<ReportTitle {id} {report} bind:title={pageTitle} />
					<div class="when">
						<time datetime={new Date(report.playedAt).toISOString()}>
							{m.played_on({ date: dateFormat.format(report.playedAt) })}
						</time>
						{#if report.gameCode}
							· {m.game_code()}
							{report.gameCode}
						{/if}
					</div>

					{#if drifted}
						<div class="notice">
							<Warning height="1.1em" width="1.1em" />
							<span>{m.report_quiz_changed()}</span>
						</div>
					{/if}

					<div class="actions">
						<div class="action-container">
							<FancyButton height="100%"
								onclick={() => downloadResults({ ...report, title: pageTitle })}
							>
								<span class="action">
									<Download height="1.1em" width="1.1em" />
									{m.download_results()}
								</span>
							</FancyButton>
						</div>
						{#if hasResponses(report)}
							<div class="action-container">
								<FancyButton height="100%"
									onclick={() => downloadResponses({ ...report, title: pageTitle })}
								>
									<span class="action">
										<Download height="1.1em" width="1.1em" />
										{m.download_responses()}
									</span>
								</FancyButton>
							</div>
						{/if}
						{#if origin}
							<div class="action-container">
								<FancyButton height="100%"
									palette="secondary"
									onclick={() => goto(resolve(localizeHref(`/quiz/${origin.id}`)))}
								>
									<span class="action">
										<Quiz height="1.1em" width="1.1em" />
										{m.open_quiz()}
									</span>
								</FancyButton>
							</div>
						{/if}
						<div class="action-container">
							<FancyButton height="100%" palette="tertiary" onclick={() => deleteDialog?.open()}>
								<span class="action">
									<Delete height="1.1em" width="1.1em" />
									{m.delete_report()}
								</span>
							</FancyButton>
						</div>
					</div>

					{#if deleteFailed}
						<p class="failed" role="alert">{m.delete_failed()}</p>
					{/if}

					<ReportBody {report} />
				</div>
			</TypicalPage>

			<ConfirmationDialog
				bind:this={deleteDialog}
				title={m.delete_report()}
				message={m.delete_report_message()}
				confirmText={m.delete_confirm()}
				onConfirm={remove}
			/>
		{/if}
	{/await}
{/if}

<style>
	.wrapper {
		max-width: 70ch;
		margin: 1em auto;
		padding: 0 0.4em;
	}

	.failed {
		margin: 0.6em 0 0;
		font-size: 0.8em;
		color: var(--danger);
	}

	.notice :global(svg) {
		flex: none;
	}

	.when {
		font-size: 0.75em;
		opacity: 0.65;
		margin-bottom: 0.8em;
	}

	.notice {
		display: flex;
		align-items: center;
		gap: 0.4em;
		/* information, not a problem: the neutral fill of the host summary's notice */
		background: var(--surface-container);
		border-radius: 0.7em;
		padding: 0.5em 0.7em;
		font-size: 0.8em;
		margin-bottom: 0.8em;
	}

	.actions {
		display: flex;
		gap: 0.3em;
		flex-wrap: wrap;
		font-size: 0.85em;
	}

	.actions .action-container {
		flex: 1;
	}

	.action {
		height: 100%;
		box-sizing: border-box;
		padding: 0 0.3em;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.4em;
	}

	.action :global(svg) {
		flex: none;
	}

	@media (max-width: 40em) {
		.actions {
			display: grid;
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}

		.action-container:last-child:nth-child(odd) {
			grid-column: 1 / -1;
		}
	}

	/* "Herunterladen" next to its icon would touch the edge */
	@media (max-width: 22em) {
		.actions {
			font-size: 0.75em;
		}
	}

	/* A phone set to large text */
	@media (max-width: 19em) {
		.actions {
			grid-template-columns: minmax(0, 1fr);
		}
	}

	@media print {
		.actions {
			display: none;
		}
	}
</style>
