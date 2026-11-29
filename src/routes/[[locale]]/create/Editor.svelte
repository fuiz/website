<script lang="ts">
	import { untrack } from 'svelte';

	import { removeIds, shareAndCopyURL } from '$lib/clientOnly';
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

	const updateStorage = debounce(() => {
		exportedFuiz = {
			...exportedFuiz,
			versionId: exportedFuiz.versionId + 1
		};
		updateCreation(
			id,
			{
				...$state.snapshot(exportedFuiz),
				config: removeIds($state.snapshot(config)),
				lastEdited: Date.now()
			},
			db
		);
	}, 500);

	$effect(() => {
		$state.snapshot(config);
		untrack(() => updateStorage());
	});

	let errorMessage = $derived(lintProblemMessages(config));

	async function onShare(showCopied: () => void) {
		await shareAndCopyURL(removeIds(config));
		showCopied();
	}
</script>

<div class="root">
	<Topbar
		bind:title={config.title}
		{id}
		{db}
		{showPublish}
		{showShare}
		onshare={onShare}
		{errorMessage}
	/>
	<Main bind:config bind:selectedSlideIndex />
</div>

<style>
	.root {
		min-height: 100dvh;
		background: var(--surface);
		display: flex;
		flex-direction: column;
	}
</style>
