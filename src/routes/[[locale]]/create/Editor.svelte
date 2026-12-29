<script lang="ts">
	import { onDestroy, tick, untrack } from 'svelte';
	import { beforeNavigate } from '$app/navigation';
	import { downloadFuiz, removeIds, shareAndCopyURL } from '$lib/clientOnly';
	import ErrorMessage from '$lib/feedback/ErrorMessage.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { lintProblemMessages } from '$lib/question-types/lintMessages';
	import { type Database, type ExportedFuiz, updateCreation } from '$lib/storage';
	import type { Base64Media, GenericFuizConfig } from '$lib/types';
	import { debounce } from '$lib/util';
	import { begin, record, redo, same, undo } from './history';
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

	type Quiz = typeof config;

	let steps = $state.raw(begin($state.snapshot(config) as Quiz));
	/** Typing in one go is undone in one go. */
	const recordStep = debounce(() => {
		// While a question is dragged, a stand-in marks where it would land
		if (config.slides.some((slide) => 'isDndShadowItem' in slide)) return;
		// The notice offers to undo the last step, which is another one now
		const next = record(steps, $state.snapshot(config) as Quiz);
		if (next !== steps) deleted = false;
		steps = next;
	}, 400);

	/** Shows a state from before, on the question that is different in it. */
	function show(next: typeof steps) {
		steps = next;
		const step = next.current;
		const now = $state.snapshot(config) as Quiz;
		const changed = step.slides.findIndex((slide, i) => !same(slide, now.slides[i]));
		if (changed !== -1) selectedSlideIndex = changed;
		else selectedSlideIndex = Math.max(0, Math.min(selectedSlideIndex, step.slides.length - 1));
		config = step;
		deleted = false;
	}

	const history = {
		get canUndo() {
			return steps.past.length > 0;
		},
		get canRedo() {
			return steps.future.length > 0;
		},
		undo() {
			recordStep.flush();
			if (history.canUndo) show(undo(steps));
		},
		redo() {
			recordStep.flush();
			if (history.canRedo) show(redo(steps));
		}
	};

	function onkeydown(event: KeyboardEvent) {
		if (!(event.ctrlKey || event.metaKey) || event.altKey || event.defaultPrevented) return;
		// A field being typed in undoes its own typing, and a dialog has nothing to undo.
		const typing = event.target instanceof Element && event.target.closest('input, textarea');
		if (typing || document.querySelector('dialog[open]')) return;
		const key = event.key.toLowerCase();
		if (key === 'z' && !event.shiftKey) history.undo();
		else if (key === 'y' || key === 'z') history.redo();
		else return;
		event.preventDefault();
	}

	/** Whether a question was just deleted, and can be brought back from the notice */
	let deleted = $state(false);
	let noticeTimer: ReturnType<typeof setTimeout> | undefined;

	async function ondeleted() {
		await tick();
		recordStep.flush();
		deleted = true;
		clearTimeout(noticeTimer);
		noticeTimer = setTimeout(() => {
			deleted = false;
		}, 8000);
	}
	onDestroy(() => clearTimeout(noticeTimer));

	// Only a change is worth saving: opening a quiz to look at it doesn't edit it.
	let opened = false;
	$effect(() => {
		$state.snapshot(config);
		untrack(() => {
			if (opened) {
				updateStorage();
				recordStep();
			}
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

<svelte:window onpagehide={updateStorage.flush} {onkeydown} />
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
		{history}
	/>
	{#if unsaved}
		<div class="unsaved" role="alert">
			<ErrorMessage errorMessage={m.changes_not_saved()} />
		</div>
	{/if}
	<Main bind:config bind:selectedSlideIndex {deleted} {ondeleted} onundo={history.undo} />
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
