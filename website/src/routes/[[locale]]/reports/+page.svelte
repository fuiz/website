<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import { moveItems } from '$lib/animation/moveItems.svelte';
	import EmptyState from '$lib/feedback/EmptyState.svelte';
	import Loading from '$lib/feedback/Loading.svelte';
	import StorageBlocked from '$lib/feedback/StorageBlocked.svelte';
	import PageHead from '$lib/layout/PageHead.svelte';
	import TypicalPage from '$lib/layout/TypicalPage.svelte';
	import Crumbs from '$lib/navigation/Crumbs.svelte';
	import { captureList, type ListPlace, returnTo } from '$lib/navigation/listPlace';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime';
	import {
		getAllReports,
		getLocalReports,
		type InternalReport,
		loadDatabase,
		loadLocalOnly,
		type ReportId
	} from '$lib/storage';
	import { matchesSearch, SEARCHABLE } from '$lib/text/titleSearch';
	import FancyAnchorButton from '$lib/ui/FancyAnchorButton.svelte';
	import QuietButton from '$lib/ui/QuietButton.svelte';
	import ReportCard from '$lib/ui/ReportCard.svelte';
	import Textfield from '$lib/ui/Textfield.svelte';
	import Bars from '~icons/ui/bars';
	import Search from '~icons/ui/search';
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

	/** Back to the field, as the button that did it is gone. */
	function clearSearch() {
		term = '';
		document.getElementById('search')?.focus();
	}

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
		{#snippet bar()}
			<Crumbs
				parent={m.your_quizzes()}
				href={resolve(localizeHref('/create'))}
				title={m.reports()}
			/>
			{#if searchable}
				<search>
					<Textfield
						id="search"
						required={false}
						disabled={false}
						bind:value={term}
						placeholder={m.search()}
						inputmode="search"
					>
						{#snippet leading()}<Search height="1.1em" width="1.1em" aria-hidden="true" />{/snippet}
					</Textfield>
				</search>
			{/if}
		{/snippet}
		<div class="wrapper">
			{#if reports.length === 0}
				<EmptyState icon={Bars} title={m.no_reports_title()} detail={m.no_reports_detail()}>
					{#snippet actions()}
						<div>
							<FancyAnchorButton href={resolve(localizeHref('/create'))}>
								<span class="way">{m.your_quizzes()}</span>
							</FancyAnchorButton>
						</div>
					{/snippet}
				</EmptyState>
			{:else}
				<p class="sr-only" role="status">{shown?.length ? '' : m.no_reports_found()}</p>
				{#if !shown?.length}
					<EmptyState icon={Search} title={m.no_reports_found()} quiet>
						{#snippet actions()}
							<div><QuietButton onclick={clearSearch}>{m.clear_search()}</QuietButton></div>
						{/snippet}
					</EmptyState>
				{/if}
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
		padding-block: 0.3em 1em;
	}

	.way {
		display: block;
		padding: 0 0.6em;
	}

	search {
		flex: 1 1 10em;
		max-width: 24em;
		margin-inline-start: auto;
	}

	@media (width <= 43.75rem) {
		search {
			flex-basis: 100%;
			max-width: none;
		}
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
