<script lang="ts">
	import { tick } from 'svelte';
	import { page } from '$app/state';
	import Loading from '$lib/feedback/Loading.svelte';
	import MissingQuiz from '$lib/feedback/MissingQuiz.svelte';
	import StorageBlocked from '$lib/feedback/StorageBlocked.svelte';
	import { addIds } from '$lib/ids';
	import PageHead from '$lib/layout/PageHead.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import {
		type CreationId,
		catchUpWithBackup,
		type Database,
		type ExportedFuiz,
		getCreation,
		loadDatabase
	} from '$lib/storage';
	import type { Base64Media, GenericFuizConfig } from '$lib/types';
	import Editor from '../../../create/Editor.svelte';

	let { data } = $props();

	let id = $derived(parseInt(page.params.id ?? '', 10));

	type Loaded = {
		id: CreationId;
		exportedFuiz: ExportedFuiz;
		config: GenericFuizConfig<Base64Media | undefined>;
		db: Database;
	};

	let status = $state<'loading' | 'failure' | 'blocked' | Loaded>('loading');

	async function load(id: CreationId) {
		if (Number.isNaN(id)) {
			status = 'failure';
			return;
		}
		const db = await loadDatabase();
		const exportedFuiz = await getCreation(id, db);
		if (!exportedFuiz) {
			status = 'failure';
			return;
		}
		const config = addIds(exportedFuiz.config);
		status = config ? { id, exportedFuiz, config, db } : 'failure';
		await tick();
		catchUpWithBackup(exportedFuiz, id, db);
	}

	$effect(() => {
		load(id).catch((error) => {
			console.error('Failed to read the quiz', error);
			status = 'blocked';
		});
	});
</script>

<PageHead title={typeof status === 'string' ? m.edit() : status.config.title || m.edit()} />

{#if status === 'loading'}
	<Loading />
{:else if status === 'failure'}
	<MissingQuiz />
{:else if status === 'blocked'}
	<StorageBlocked />
{:else}
	<Editor
		bind:id={status.id}
		bind:exportedFuiz={status.exportedFuiz}
		bind:config={status.config}
		db={status.db}
		showPublish={data.showPublish}
		showShare={data.showShare}
		initialSlide={(Number(page.url.searchParams.get('slide')) || 1) - 1}
	/>
{/if}
