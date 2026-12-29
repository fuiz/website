<script lang="ts">
	import Loading from '$lib/feedback/Loading.svelte';
	import StorageBlocked from '$lib/feedback/StorageBlocked.svelte';
	import PageHead from '$lib/layout/PageHead.svelte';
	import TypicalPage from '$lib/layout/TypicalPage.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import {
		getLocalReports,
		type InternalReport,
		loadDatabase,
		loadLocalOnly,
		type ReportId,
		syncRemoteReports
	} from '$lib/storage';
	import ReportCard from '$lib/ui/ReportCard.svelte';

	let reports = $state.raw<[ReportId, InternalReport][]>();
	/** Until a backup had its say, having none here may not mean there are none. */
	let syncing = $state(true);

	async function load() {
		reports = await getLocalReports(await loadLocalOnly());
		try {
			const db = await loadDatabase();
			if (!db.remote) return;
			await syncRemoteReports(db);
			reports = await getLocalReports(db);
		} catch (error) {
			// Those on this device are shown all the same
			console.error('Failed to sync the reports', error);
		} finally {
			syncing = false;
		}
	}
	const loading = load();
</script>

<PageHead title={`${m.reports()} | Fuiz`} />

{#if reports === undefined || (reports.length === 0 && syncing)}
	{#await loading}
		<Loading />
	{:catch}
		<StorageBlocked />
	{/await}
{:else}
	<TypicalPage>
		<div class="wrapper">
			<h1>{m.reports()}</h1>
			{#if reports.length === 0}
				<div class="empty">
					<div class="empty-title">{m.no_reports_title()}</div>
					<div class="empty-detail">{m.no_reports_detail()}</div>
				</div>
			{:else}
				<ul class="list">
					{#each reports as [id, report] (id)}
						<li><ReportCard {id} {report} /></li>
					{/each}
				</ul>
			{/if}
		</div>
	</TypicalPage>
{/if}

<style>
	.wrapper {
		max-width: 90ch;
		margin: 1em auto;
		padding: 0 0.4em;
	}

	h1 {
		font-size: 1.5em;
		font-family: var(--alternative-font);
		line-height: 1;
		margin: 0 0 0.4em;
		opacity: 0.7;
	}

	.empty {
		border: 1px dashed var(--outline);
		border-radius: 0.7em;
		padding: 1.5em 1em;
		text-align: center;
	}

	.empty-title {
		font-weight: 700;
	}

	.empty-detail {
		font-size: 0.8em;
		opacity: 0.7;
		margin-top: 0.2em;
	}

	.list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 22ch), 1fr));
		gap: 0.5em;
	}

	/* A grid item stretches, so each card fills the height of its row. */
	.list li {
		display: grid;
	}
</style>
