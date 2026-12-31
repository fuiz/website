<script lang="ts">
	import { resolve } from '$app/paths';

	import { page } from '$app/state';
	import { env } from '$env/dynamic/public';
	import ErrorPage from '$lib/feedback/ErrorPage.svelte';
	import Loading from '$lib/feedback/Loading.svelte';
	import MissingQuiz from '$lib/feedback/MissingQuiz.svelte';
	import StorageBlocked from '$lib/feedback/StorageBlocked.svelte';
	import TypicalPage from '$lib/layout/TypicalPage.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime';
	import type { Database } from '$lib/storage';
	import { getAllCreations, getCreation, loadDatabase } from '$lib/storage';
	import CreationsPicker from '$lib/ui/CreationsPicker.svelte';
	import Publish from './Publish.svelte';

	let { data } = $props();

	function parseIntOrNull(str: string | null): number | null {
		if (str === null) {
			return null;
		}
		try {
			return Number.parseInt(str, 10);
		} catch {
			return null;
		}
	}

	let id = $derived(parseIntOrNull(page.url.searchParams.get('id')));
	const title = m.publish_title();
	const description = m.publish_desc();

	async function joinCreation(db: Database, filteredId: number) {
		return { db, creation: await getCreation(filteredId, db) };
	}
</script>

<svelte:head>
	<title>{title}</title>
	<meta property="og:title" content={title} />
	<meta name="description" content={description} />
	<meta property="og:description" content={description} />
	<link rel="canonical" href={localizeHref(`${env.PUBLIC_PLAY_URL}/publish`)} />
</svelte:head>

{#if !data.showPublish}
	<ErrorPage title={m.publish_unavailable()} retry />
{:else if id}
	{const filteredId = $derived(id)}
	{#await loadDatabase().then((db) => joinCreation(db, filteredId))}
		<Loading />
	{:then { creation }}
		{#if creation}
			<Publish {creation} {id} account={data.account} others={data.others} />
		{:else}
			<MissingQuiz />
		{/if}
	{:catch}
		<StorageBlocked />
	{/await}
{:else}
	{#await loadDatabase().then((db) => getAllCreations(db))}
		<Loading />
	{:then creations}
		<TypicalPage>
			<section>
				{#if creations.length > 0}
					<h1>{m.choose_local()}</h1>
				{/if}
				<CreationsPicker {creations} href={(id) => resolve(localizeHref(`/publish?id=${id}`))} />
			</section>
		</TypicalPage>
	{:catch}
		<StorageBlocked />
	{/await}
{/if}

<style>
	section {
		padding-block: 0.3em 1em;
	}

	h1 {
		margin: 0 0 0.5em;
		font-family: var(--alternative-font);
		font-size: 1.6em;
		line-height: 1.2;
	}
</style>
