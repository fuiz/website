<script lang="ts">
	import { onDestroy, onMount, tick, untrack } from 'svelte';
	import { beforeNavigate, replaceState } from '$app/navigation';
	import { navigating, page } from '$app/state';
	import { addIds, downloadFuiz, removeIds, shareAndCopyURL } from '$lib/clientOnly';
	import ErrorMessage from '$lib/feedback/ErrorMessage.svelte';
	import { listNames } from '$lib/listNames';
	import * as m from '$lib/paraglide/messages.js';
	import { describeProblems } from '$lib/question-types/lintMessages';
	import {
		type Database,
		type EditorMessage,
		type ExportedFuiz,
		getCreation,
		takeKept,
		updateCreation
	} from '$lib/storage';
	import type { Base64Media, GenericFuizConfig } from '$lib/types';
	import { composes, newId, shortcutLetter } from '$lib/typing';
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
			tabs?.postMessage({ version: exportedFuiz.versionId } satisfies EditorMessage);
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

	/** What the other version is called when this quiz was also changed on another device */
	let kept = $state<string[]>([]);

	/**
	 * Takes over what another tab has stored since, or what came from another device. What is being
	 * changed here goes first; a version from another device is then kept as a quiz of its own.
	 */
	async function catchUp() {
		kept = [...kept, ...takeKept(id)];
		const stored = await getCreation(id, db);
		if (!stored) return;
		const isNewer = stored.versionId > exportedFuiz.versionId;
		if (!isNewer && stored.from === exportedFuiz.from) return;
		if (pending) {
			// Saved after theirs, so that they take over this one in turn
			if (isNewer) exportedFuiz.versionId = stored.versionId;
			return;
		}
		// Only its number changed, for the backup's sake
		if (same(plainCopy(stored.config), removeIds(plainCopy(config)))) {
			exportedFuiz = stored;
			return;
		}
		adopted = true;
		exportedFuiz = stored;
		const theirs = addIds(stored.config);
		// What is known of a question goes by its id, which another one must not get
		const known = theirs.slides.length === config.slides.length;
		theirs.slides.forEach((slide, i) => {
			slide.id = known ? config.slides[i].id : newId();
		});
		await step(() => {
			config = theirs;
			selectedSlideIndex = Math.max(0, Math.min(selectedSlideIndex, theirs.slides.length - 1));
		}, false);
	}

	onMount(() => {
		tabs = new BroadcastChannel(`fuiz-quiz-${id}`);
		tabs.onmessage = ({ data }: MessageEvent<EditorMessage>) => {
			if (data === 'save') updateStorage.flush();
			else catchUp();
		};
		return () => {
			// What is saved on the way out is still told to the others
			const last = tabs;
			setTimeout(() => last?.close(), 1000);
		};
	});

	type Quiz = typeof config;

	let steps = $state.raw(begin(plainCopy(config)));
	/** Whether a word is being composed, as in Chinese, whose letters so far are no step */
	let composing = false;
	/** Typing in one go is undone in one go. */
	const recordStep = debounce(() => {
		if (composing) return;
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
		// The questions that stay the same are not put together anew
		const current = new Map(now.slides.map((slide, i) => [slide.id, i]));
		const slides = step.slides.map((slide) => {
			const at = current.get(slide.id);
			return at !== undefined && same(slide, now.slides[at]) ? config.slides[at] : slide;
		});
		config = { ...step, slides };
		deleted = false;
	}

	const writable = 'input:not([type=checkbox], [type=file]), textarea';

	/**
	 * Goes back or forth from inside the question, where fields can come and go by that, and keeps
	 * the keyboard there: at what changed when that is text and `follow` is set, or else where it
	 * was.
	 */
	async function step(go: () => void, follow = true) {
		const focused = document.activeElement;
		// In the list the keyboard goes along to the question shown
		if (focused?.closest('#sidebar .slides')) {
			go();
			await main?.reveal(true);
			return;
		}
		const kind = focused?.matches(writable) ? writable : 'button';
		const all = () =>
			[...(root?.querySelectorAll<HTMLElement>(`#title, .editor-main :is(${kind})`) ?? [])].filter(
				(element) => !element.closest('[inert]')
			);
		const field = (element?: Element | null) =>
			element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement
				? element
				: undefined;
		const text = (element: HTMLElement) => field(element)?.value ?? '';
		const before = all();
		const at = before.indexOf(focused as HTMLElement);
		const texts = before.map(text);
		const [start, end] = [field(focused)?.selectionStart, field(focused)?.selectionEnd];
		const slide = selectedSlideIndex;
		go();
		if (at === -1) return;
		await tick();
		const after = all();
		const changed = after.findIndex((element, i) => text(element) !== texts[i]);
		const next =
			(follow && slide === selectedSlideIndex && changed !== -1 && after[changed]) ||
			after[Math.min(at, after.length - 1)];
		next?.focus();
		const written = field(next);
		if (!written) return;
		if (slide !== selectedSlideIndex) {
			written.setSelectionRange(written.value.length, written.value.length);
			return;
		}
		const old = texts[after.indexOf(written)] ?? '';
		// Nothing changed there: the caret stays
		if (old === written.value) {
			written.setSelectionRange(start ?? old.length, end ?? old.length);
			return;
		}
		// Behind the letters that came back, or where those that went were
		let same = 0;
		const most = Math.min(old.length, written.value.length);
		while (same < most && old.at(-1 - same) === written.value.at(-1 - same)) same++;
		written.setSelectionRange(written.value.length - same, written.value.length - same);
	}

	async function stepTo(step: () => Parameters<typeof show>[0]) {
		const focused = document.activeElement !== document.body;
		show(step());
		await tick();
		// What had the focus may be gone, like the button for a picture that is back
		main?.reveal(focused && document.activeElement === document.body);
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
			if (history.canUndo) stepTo(() => undo(steps));
		},
		redo() {
			recordStep.flush();
			if (history.canRedo) stepTo(() => redo(steps));
		}
	};

	function onkeydown(event: KeyboardEvent) {
		if (!(event.ctrlKey || event.metaKey) || event.altKey || event.defaultPrevented) return;
		const key = shortcutLetter(event);
		// The browser would offer to save the web page. Changes are stored on their own.
		if (key === 's' && !event.shiftKey) {
			event.preventDefault();
			updateStorage.flush();
			return;
		}
		if (composes(event) || document.querySelector('dialog[open]')) return;
		if (event.key === 'Enter') {
			event.preventDefault();
			main?.add();
			return;
		}
		// Browsers undo only what was typed, and forget even that once a list is pasted, say.
		if (event.target instanceof Element && event.target.closest('[data-own-undo]')) return;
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
					// The next page is about to read it
					if (navigating.to) updateStorage.flush();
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
			// Not `page.url`, which stays as it was when the page was opened
			const url = new URL(location.href);
			const now = url.searchParams.get('slide') ?? '1';
			if (now === slide || selectedSlideIndex < 0) return;
			url.searchParams.set('slide', slide);
			// eslint-disable-next-line svelte/no-navigation-without-resolve -- the page it is on
			replaceState(url, page.state);
		});
	});

	let problems = $derived(describeProblems(config));

	let main = $state<Main>();
	let root = $state<HTMLElement>();

	const onShare = () => shareAndCopyURL(removeIds(plainCopy(config)));

	let downloadFailed = $state(false);
	async function onDownload() {
		downloadFailed = false;
		try {
			await downloadFuiz(removeIds(plainCopy(config)));
		} catch (error) {
			console.error('Failed to download', error);
			downloadFailed = true;
		}
	}
</script>

<svelte:window
	onpagehide={updateStorage.flush}
	onbeforeunload={(event) => {
		// Leaving would lose what couldn't be stored
		if (unsaved) event.preventDefault();
	}}
	{onkeydown}
	oncompositionstart={() => (composing = true)}
	oncompositionend={() => {
		composing = false;
		recordStep();
	}}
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
		onproblem={(slide) => main?.showProblem(slide)}
		{history}
	/>
	{#if unsaved || downloadFailed}
		<div class="problem" role="alert">
			<ErrorMessage errorMessage={unsaved ? m.changes_not_saved() : m.download_failed()} />
		</div>
	{/if}
	<p class="kept" class:empty={kept.length === 0} role="status">
		{kept.length > 0 ? m.kept_both_versions({ titles: listNames(kept) }) : ''}
	</p>
	<Main bind:this={main} bind:config bind:selectedSlideIndex {deleted} {ondeleted} onundo={history.undo} />
</div>

<style>
	/* A question that grows past the window would push everything aside for the scroll bar */
	:global(html:has(#editor)) {
		scrollbar-gutter: stable;
		/* The room kept for it goes on from the bar above and the settings beside it */
		background: var(--surface-container-low);
	}

	.root {
		min-height: 100dvh;
		background: var(--surface);
		display: flex;
		flex-direction: column;
	}

	.kept {
		margin: 0;
		padding: 0.5em 0.7em;
		font-size: 0.85em;
		text-align: center;
		overflow-wrap: anywhere;
	}

	.kept.empty {
		padding: 0;
	}

	.problem {
		position: sticky;
		top: 0;
		z-index: 1;
		padding: 0.4em 0.7em;
		background: var(--surface);
	}
</style>
