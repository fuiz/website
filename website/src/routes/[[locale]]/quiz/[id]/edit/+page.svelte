<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { page } from '$app/state';
	import Loading from '$lib/feedback/Loading.svelte';
	import MissingQuiz from '$lib/feedback/MissingQuiz.svelte';
	import StorageBlocked from '$lib/feedback/StorageBlocked.svelte';
	import { addIds } from '$lib/ids';
	import PageHead from '$lib/layout/PageHead.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import {
		type BackupOutcome,
		type CreationId,
		catchUpWithBackup,
		type Database,
		type ExportedFuiz,
		loadDatabase
	} from '$lib/storage';
	import type { Base64Media, GenericFuizConfig } from '$lib/types';
	import Editor from '../../../create/Editor.svelte';

	let { data } = $props();

	type Read = Awaited<typeof data.quiz.read>;

	type Loaded = {
		id: CreationId;
		exportedFuiz: ExportedFuiz;
		config: GenericFuizConfig<Base64Media | undefined>;
		db: Database;
		/** Whether it isn't known yet if there is a backup */
		asking: boolean;
		backup?: Promise<BackupOutcome> | undefined;
	};

	type Status = 'loading' | 'failure' | 'blocked' | Loaded;

	function statusOf(read: Read): Status {
		if (read === 'blocked') return 'blocked';
		if (!read) return 'failure';
		return { ...read, asking: true, config: addIds(read.exportedFuiz.config) };
	}

	let shown = untrack(() => data.quiz.read);
	let status = $state<Status>(
		untrack(() => (data.quiz.read instanceof Promise ? 'loading' : statusOf(data.quiz.read)))
	);

	/** The quiz is here already, and doesn't wait for the network to say who is logged in. */
	async function findBackup(read: Read) {
		if (!read || read === 'blocked') return;
		const db = await loadDatabase();
		if (read !== (await data.quiz.read) || typeof status === 'string') return;
		status.db = db;
		status.asking = false;
		await tick();
		status.backup = catchUpWithBackup(read.exportedFuiz, read.id, db);
	}

	$effect(() => {
		const reading = data.quiz.read;
		untrack(async () => {
			const read = await reading;
			if (reading !== data.quiz.read) return;
			if (reading instanceof Promise || reading !== shown) status = statusOf(read);
			shown = reading;
			await findBackup(read);
		}).catch((error) => console.error('Failed to look for a backup', error));
	});
</script>

<!-- Without a connection there was no asking for one -->
<svelte:window
	ononline={async () => {
		if (typeof status !== 'string' && !status.db.remote) await findBackup(await data.quiz.read);
	}}
/>

<PageHead title={typeof status === 'string' ? m.edit() : status.config.title || m.edit()} />

{#if status === 'loading'}
	<Loading />
{:else if status === 'failure'}
	<MissingQuiz />
{:else if status === 'blocked'}
	<StorageBlocked />
{:else}
	<!-- Going back several pages at once can lead straight to another quiz -->
	{#key status.id}
		<Editor
			bind:id={status.id}
			bind:exportedFuiz={status.exportedFuiz}
			bind:config={status.config}
			db={status.db}
			asking={status.asking}
			backup={status.backup}
			showPublish={data.showPublish}
			showShare={data.showShare}
			initialSlide={(Number(page.url.searchParams.get('slide')) || 1) - 1}
		/>
	{/key}
{/if}
