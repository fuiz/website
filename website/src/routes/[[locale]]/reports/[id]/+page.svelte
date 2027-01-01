<script lang="ts">
	import { untrack } from 'svelte';
	import { afterNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import ConfirmationDialog from '$lib/feedback/ConfirmationDialog.svelte';
	import ErrorPage from '$lib/feedback/ErrorPage.svelte';
	import Loading from '$lib/feedback/Loading.svelte';
	import StorageBlocked from '$lib/feedback/StorageBlocked.svelte';
	import { dateFormatter } from '$lib/language/dates';
	import TypicalPage from '$lib/layout/TypicalPage.svelte';
	import Crumbs from '$lib/navigation/Crumbs.svelte';
	import { openedFrom } from '$lib/navigation/listPlace';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime';
	import { downloadResponses, downloadResults } from '$lib/reports/reportFiles';
	import { hasResponses } from '$lib/reports/reports';
	import { deleteReport, loadLocalOnly } from '$lib/storage';
	import OverflowMenu from '$lib/ui/OverflowMenu.svelte';
	import QuietButton from '$lib/ui/QuietButton.svelte';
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
				{#snippet bar()}
					<Crumbs parent={m.reports()} href={resolve(localizeHref('/reports'))}>
						<ReportTitle {id} {report} bind:title={pageTitle} />
					</Crumbs>
				{/snippet}
				<div class="wrapper">
					<h1 class="sr-only">{pageTitle.trim() || m.untitled()}</h1>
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

					{#if deleteFailed}
						<p class="failed" role="alert">{m.delete_failed()}</p>
					{/if}

					<ReportBody {report}>
						{#snippet actions()}
						<div class="actions">
							<QuietButton onclick={() => downloadResults({ ...report, title: pageTitle })}>
								<Download height="1.2em" width="1.2em" aria-hidden="true" />
								{m.download_results()}
							</QuietButton>
							<OverflowMenu
								id="report-options"
								label={m.options()}
								items={[
									...(origin
										? [
												{
													label: m.open_quiz(),
													icon: Quiz,
													onclick: () => goto(resolve(localizeHref(`/quiz/${origin.id}`)))
												}
											]
										: []),
									...(hasResponses(report)
										? [
												{
													label: m.download_responses(),
													icon: Download,
													onclick: () => downloadResponses({ ...report, title: pageTitle })
												}
											]
										: []),
									{
										label: m.delete_report(),
										icon: Delete,
										danger: true,
										onclick: () => deleteDialog?.open()
									}
								]}
							/>
						</div>
						{/snippet}
					</ReportBody>
				</div>
			</TypicalPage>

			<ConfirmationDialog
				bind:this={deleteDialog}
				title={m.delete_report()}
				message={m.delete_report_message()}
				choices={[{ text: m.delete_confirm(), onchoose: remove }]}
			/>
		{/if}
	{/await}
{/if}

<style>
	.wrapper {
		padding-block: 0.3em 1em;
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
		font-size: 0.85em;
		opacity: 0.75;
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
		align-items: center;
		gap: 0.4em;
	}

	.actions > :global(button) {
		white-space: nowrap;
	}

	@media print {
		.actions {
			display: none;
		}
	}
</style>
