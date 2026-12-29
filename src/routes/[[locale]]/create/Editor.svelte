<script lang="ts">
	import { onDestroy, onMount, tick, untrack } from 'svelte';
	import { beforeNavigate, replaceState } from '$app/navigation';
	import { page } from '$app/state';
	import { addIds, downloadFuiz, removeIds, shareAndCopyURL } from '$lib/clientOnly';
	import ErrorMessage from '$lib/feedback/ErrorMessage.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { describeProblems } from '$lib/question-types/lintMessages';
	import { type Database, type ExportedFuiz, getCreation, updateCreation } from '$lib/storage';
	import type { Base64Media, GenericFuizConfig } from '$lib/types';
	import { debounce, plainCopy } from '$lib/util';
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

	/** Other tabs with the same quiz open, which would otherwise save over what is done here */
	let tabs: BroadcastChannel | undefined;
	/** Whether something here isn't stored yet */
	let pending = false;

	let retryTimer: ReturnType<typeof setTimeout> | undefined;
	onDestroy(() => clearTimeout(retryTimer));

	const updateStorage = debounce(async () => {
		pending = false;
		exportedFuiz = {
			...exportedFuiz,
			versionId: exportedFuiz.versionId + 1
		};
		try {
			await updateCreation(
				id,
				{
					...exportedFuiz,
					config: removeIds(plainCopy(config)),
					lastEdited: Date.now()
				},
				db
			);
			unsaved = false;
			tabs?.postMessage(exportedFuiz.versionId);
		} catch (error) {
			console.error('Failed to save the quiz', error);
			unsaved = true;
			pending = true;
			// Room may have been made since
			clearTimeout(retryTimer);
			retryTimer = setTimeout(updateStorage, 10_000);
		}
	}, 500);

	/** Whether the quiz as it is now came from storage, and so has nothing to save */
	let adopted = false;

	/** Takes over what another tab has stored since. What is being changed here goes first. */
	async function catchUp() {
		const stored = await getCreation(id, db);
		if (!stored || stored.versionId <= exportedFuiz.versionId) return;
		if (pending) {
			// Saved after theirs, so that they take over this one in turn
			exportedFuiz.versionId = stored.versionId;
			return;
		}
		adopted = true;
		exportedFuiz = stored;
		config = addIds(stored.config);
		selectedSlideIndex = Math.max(0, Math.min(selectedSlideIndex, config.slides.length - 1));
	}

	onMount(() => {
		tabs = new BroadcastChannel(`fuiz-quiz-${id}`);
		tabs.onmessage = catchUp;
		return () => {
			// What is saved on the way out is still told to the others
			const last = tabs;
			setTimeout(() => last?.close(), 1000);
		};
	});

	type Quiz = typeof config;

	let steps = $state.raw(begin(plainCopy(config)));
	/** Typing in one go is undone in one go. */
	const recordStep = debounce(() => {
		// While a question is dragged, a stand-in marks where it would land
		if (config.slides.some((slide) => 'isDndShadowItem' in slide)) return;
		// The notice offers to undo the last step, which is another one now
		const next = record(steps, plainCopy(config));
		if (next !== steps) deleted = false;
		steps = next;
	}, 400);

	/** Shows a state from before, on the question that is different in it. */
	function show(next: typeof steps) {
		steps = next;
		const step = next.current;
		const now = plainCopy(config);
		const changed = step.slides.findIndex((slide, i) => !same(slide, now.slides[i]));
		if (changed !== -1) selectedSlideIndex = changed;
		else selectedSlideIndex = Math.max(0, Math.min(selectedSlideIndex, step.slides.length - 1));
		config = step;
		deleted = false;
	}

	const writable = 'input:not([type=checkbox], [type=file]), textarea';

	/**
	 * Goes back or forth from inside the question, which is put together anew by that, and keeps
	 * the keyboard there: at what changed when that is text, or else where it was.
	 */
	async function step(go: () => void) {
		const focused = document.activeElement;
		const kind = focused?.matches(writable) ? writable : 'button';
		const all = () =>
			[...(root?.querySelectorAll<HTMLElement>(`#title, .editor-main :is(${kind})`) ?? [])].filter(
				(element) => !element.closest('[inert]')
			);
		const text = (element: HTMLElement) =>
			element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement
				? element.value
				: '';
		const before = all();
		const at = before.indexOf(focused as HTMLElement);
		const texts = before.map(text);
		const slide = selectedSlideIndex;
		go();
		if (at === -1) return;
		await tick();
		const after = all();
		const changed = after.findIndex((element, i) => text(element) !== texts[i]);
		const next =
			(slide === selectedSlideIndex && changed !== -1 && after[changed]) ||
			after[Math.min(at, after.length - 1)];
		next?.focus();
		if (!(next instanceof HTMLInputElement || next instanceof HTMLTextAreaElement)) return;
		// Behind the letters that came back, or where those that went were
		const old = texts[after.indexOf(next)] ?? '';
		let same = 0;
		const most = Math.min(old.length, next.value.length);
		while (same < most && old.at(-1 - same) === next.value.at(-1 - same)) same++;
		next.setSelectionRange(next.value.length - same, next.value.length - same);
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
		// The browser would offer to save the web page. Changes are stored on their own.
		if (event.key.toLowerCase() === 's' && !event.shiftKey) {
			event.preventDefault();
			updateStorage.flush();
			return;
		}
		if (event.isComposing || document.querySelector('dialog[open]')) return;
		if (event.key === 'Enter') {
			event.preventDefault();
			main?.add();
			return;
		}
		// Browsers undo only what was typed, and forget even that once a list is pasted, say.
		if (event.target instanceof Element && event.target.closest('[data-own-undo]')) return;
		const key = event.key.toLowerCase();
		if (key === 'z' && !event.shiftKey) step(history.undo);
		else if (key === 'y' || key === 'z') step(history.redo);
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
		plainCopy(config);
		untrack(() => {
			if (opened) {
				if (!adopted) {
					pending = true;
					updateStorage();
				}
				recordStep();
			}
			adopted = false;
			opened = true;
		});
	});

	// What was typed last is still waiting to be saved when the host leaves right after,
	// for the page that starts the game, say, or by closing the tab.
	beforeNavigate(updateStorage.flush);
	onDestroy(updateStorage.flush);

	/** Keeps the open question in the address, for coming back to it or loading the page again. */
	$effect(() => {
		const slide = String(selectedSlideIndex + 1);
		untrack(() => {
			const now = page.url.searchParams.get('slide') ?? '1';
			if (now === slide || selectedSlideIndex < 0) return;
			const url = new URL(page.url);
			url.searchParams.set('slide', slide);
			// eslint-disable-next-line svelte/no-navigation-without-resolve -- the page it is on
			replaceState(url, page.state);
		});
	});

	let problems = $derived(describeProblems(config));

	let main = $state<Main>();
	let root = $state<HTMLElement>();

	const onShare = () => shareAndCopyURL(removeIds(plainCopy(config)));
	const onDownload = () => downloadFuiz(removeIds(plainCopy(config)));
</script>

<svelte:window
	onpagehide={updateStorage.flush}
	onbeforeunload={(event) => {
		// Leaving would lose what couldn't be stored
		if (unsaved) event.preventDefault();
	}}
	{onkeydown}
/>
<svelte:document
	onvisibilitychange={() => {
		if (document.visibilityState === 'hidden') updateStorage.flush();
		// A tab put to sleep in the background may not have heard of it
		else catchUp();
	}}
/>

<div class="root" bind:this={root}>
	<Topbar
		bind:title={config.title}
		{id}
		{showPublish}
		{showShare}
		onshare={onShare}
		ondownload={onDownload}
		{problems}
		onproblem={(slide) => main?.show(slide)}
		{history}
	/>
	{#if unsaved}
		<div class="unsaved" role="alert">
			<ErrorMessage errorMessage={m.changes_not_saved()} />
		</div>
	{/if}
	<Main bind:this={main} bind:config bind:selectedSlideIndex {deleted} {ondeleted} onundo={history.undo} />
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
