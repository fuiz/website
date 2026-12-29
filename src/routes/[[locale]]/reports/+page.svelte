<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { moveItems } from '$lib/animation/moveItems.svelte';
	import Loading from '$lib/feedback/Loading.svelte';
	import StorageBlocked from '$lib/feedback/StorageBlocked.svelte';
	import PageHead from '$lib/layout/PageHead.svelte';
	import TypicalPage from '$lib/layout/TypicalPage.svelte';
	import { captureList, type ListPlace, returnTo } from '$lib/listPlace';
	import * as m from '$lib/paraglide/messages.js';
	import {
		getAllReports,
		getLocalReports,
		type InternalReport,
		loadDatabase,
		loadLocalOnly,
		type ReportId
	} from '$lib/storage';
	import { matchesSearch, SEARCHABLE } from '$lib/titleSearch';
	import ReportCard from '$lib/ui/ReportCard.svelte';
	import Textfield from '$lib/ui/Textfield.svelte';
	import type { Snapshot } from './$types';

	let { data } = $props();

	let reports = $state.raw<[ReportId, InternalReport][] | undefined>(
		untrack(() => (data.reports.read instanceof Promise ? undefined : data.reports.read))
	);
	/** Until a backup had its say, having none here may not mean there are none. */
	let syncing = $state(true);

	let term = $state('');
	let searchable = $derived((reports?.length ?? 0) >= SEARCHABLE);
	let shown = $derived(
		searchable && term.trim()
			? reports?.filter(([, { title }]) => matchesSearch(title.trim() || m.untitled(), term.trim()))
			: reports
	);

	let list = $state<HTMLElement>();
	const motion = moveItems(
		() => shown,
		() => list
	);

	export const snapshot: Snapshot<ListPlace> = {
		capture: () => captureList(term),
		restore: async (place) => {
			if (place.term) {
				motion.skipNext();
				term = place.term;
				await tick();
			}
			returnTo(place);
		}
	};

	async function load() {
		reports = await getLocalReports(await loadLocalOnly());
		try {
			const db = await loadDatabase();
			if (!db.remote) return;
			// What did come through is shown, also when some of it didn't
			reports = await getAllReports(db);
		} catch (error) {
			// Those on this device are shown all the same
			console.error('Failed to sync the reports', error);
		} finally {
			syncing = false;
		}
	}
	const loading = load();

	/** One may have been deleted, renamed or saved in another tab in the meantime. */
	async function catchUp() {
		if (document.visibilityState !== 'visible' || reports === undefined || syncing) return;
		try {
			reports = await getLocalReports(await loadLocalOnly());
		} catch (error) {
			console.error('Failed to read the reports again', error);
		}
	}
</script>

<svelte:document onvisibilitychange={catchUp} />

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
				{#if searchable}
					<div class="search" role="search">
						<Textfield
							id="search"
							required={false}
							disabled={false}
							bind:value={term}
							placeholder={m.search()}
							inputmode="search"
						/>
					</div>
				{/if}
				<p class="none" class:sr-only={shown?.length} role="status">
					{shown?.length ? '' : m.no_reports_found()}
				</p>
				<ul class="list" bind:this={list}>
					{#each shown as [id, report] (id)}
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

	.search {
		margin-bottom: 0.8em;
	}

	.none {
		margin: 0;
		padding: 1em;
		text-align: center;
		color: var(--on-surface-variant);
	}

	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		overflow: hidden;
		clip-path: inset(50%);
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
