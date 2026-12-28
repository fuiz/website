<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import { beforeNavigate } from '$app/navigation';
	import { downloadFuiz, removeIds, shareAndCopyURL } from '$lib/clientOnly';
	import ErrorMessage from '$lib/feedback/ErrorMessage.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { lintProblemMessages } from '$lib/question-types/lintMessages';
	import { type Database, type ExportedFuiz, updateCreation } from '$lib/storage';
	import type { Base64Media, GenericFuizConfig } from '$lib/types';
	import { debounce } from '$lib/util';
	import Main from './Main.svelte';
	import Topbar from './Topbar.svelte';

	let {
		id = $bindable(),
		exportedFuiz = $bindable(),
		config = $bindable(),
		db,
		showPublish,
		showShare,
		initialSlide = 0
	}: {
		id: number;
		exportedFuiz: ExportedFuiz;
		config: GenericFuizConfig<Base64Media | undefined>;
		db: Database;
		showPublish?: boolean;
		showShare?: boolean;
		/** The slide to open on, from 0 */
		initialSlide?: number;
	} = $props();

	let selectedSlideIndex = $state(
		untrack(() => Math.min(Math.max(initialSlide, 0), Math.max(config.slides.length - 1, 0)))
	);

	/** Whether the last changes could not be stored */
	let unsaved = $state(false);

	const updateStorage = debounce(async () => {
		exportedFuiz = {
			...exportedFuiz,
			versionId: exportedFuiz.versionId + 1
		};
		try {
			await updateCreation(
				id,
				{
					...$state.snapshot(exportedFuiz),
					config: removeIds($state.snapshot(config)),
					lastEdited: Date.now()
				},
				db
			);
			unsaved = false;
		} catch (error) {
			console.error('Failed to save the quiz', error);
			unsaved = true;
		}
	}, 500);

	// Only a change is worth saving: opening a quiz to look at it doesn't edit it.
	let opened = false;
	$effect(() => {
		$state.snapshot(config);
		untrack(() => {
			if (opened) updateStorage();
			opened = true;
		});
	});

	// What was typed last is still waiting to be saved when the host leaves right after,
	// for the page that starts the game, say, or by closing the tab.
	beforeNavigate(updateStorage.flush);
	onDestroy(updateStorage.flush);

	let errorMessage = $derived(lintProblemMessages(config));

	const onShare = () => shareAndCopyURL(removeIds($state.snapshot(config)));
	const onDownload = () => downloadFuiz(removeIds($state.snapshot(config)));
</script>

<svelte:window onpagehide={updateStorage.flush} />
<svelte:document
	onvisibilitychange={() => {
		if (document.visibilityState === 'hidden') updateStorage.flush();
	}}
/>

<div class="root">
	<Topbar
		bind:title={config.title}
		{id}
		{showPublish}
		{showShare}
		onshare={onShare}
		ondownload={onDownload}
		{errorMessage}
	/>
	{#if unsaved}
		<div class="unsaved" role="alert">
			<ErrorMessage errorMessage={m.changes_not_saved()} />
		</div>
	{/if}
	<Main bind:config bind:selectedSlideIndex />
</div>

<style>
	.root {
		min-height: 100dvh;
		background: var(--surface);
		display: flex;
		flex-direction: column;
	}

	.unsaved {
		position: sticky;
		top: 0;
		z-index: 1;
		padding: 0.4em 0.7em;
		background: var(--surface);
	}
</style>
