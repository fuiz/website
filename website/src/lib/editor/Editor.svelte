<script lang="ts">
	import { onDestroy, onMount, tick, untrack } from 'svelte';
	import { beforeNavigate, replaceState } from '$app/navigation';
	import { navigating, page } from '$app/state';
	import ErrorMessage from '$lib/feedback/ErrorMessage.svelte';
	import { listNames } from '$lib/language/listNames';
	import * as m from '$lib/paraglide/messages.js';
	import { describeProblems } from '$lib/question-types/common/lintMessages';
	import { downloadFuiz } from '$lib/quiz/downloadFuiz';
	import { removeIds } from '$lib/quiz/ids';
	import { shareAndCopyURL } from '$lib/quiz/shareFuiz';
	import {
		type BackupOutcome,
		catchUpWithBackup,
		type Database,
		type EditorMessage,
		type ExportedFuiz,
		getCreation,
		loadLocalOnly,
		markOf,
		replaceCreation,
		takeKept,
		updateCreation
	} from '$lib/storage';
	import { composes, shortcutLetter } from '$lib/text/typing';
	import type { Base64Media, GenericFuizConfig } from '$lib/types';
	import { debounce, plainCopy } from '$lib/util';
	import { amend, begin, record, redo, same, undo, whereChanged } from './history';
	import Main from './Main.svelte';
	import { applyChange, changeOf } from './mergeTabs';
	import { saveState } from './saveState';
	import Topbar from './Topbar.svelte';

	let {
		id = $bindable(),
		exportedFuiz = $bindable(),
		config = $bindable(),
		db,
		asking,
		backup,
		showPublish,
		initialSlide = 0
	}: {
		id: number;
		exportedFuiz: ExportedFuiz;
		config: GenericFuizConfig<Base64Media | undefined>;
		db: Database;
		/** Whether it isn't known yet if there is a backup */
		asking: boolean;
		/** How it goes to bring the quiz and its backup to the same version, begun on opening it */
		backup: Promise<BackupOutcome> | undefined;
		showPublish?: boolean;
		/** The slide to open on, from 0 */
		initialSlide?: number;
	} = $props();

	let selectedSlideIndex = $state(
		untrack(() => Math.min(Math.max(initialSlide, 0), Math.max(config.slides.length - 1, 0)))
	);

	/** Whether the last changes could not be stored */
	let unsaved = $state(false);

	/** Other tabs with the same quiz open, which hear of what is stored here, and the other way */
	let tabs: BroadcastChannel | undefined;
	/** Whether something here isn't stored yet, and since when */
	let pending = $state(false);
	let pendingSince = 0;
	/** How many saves are on their way */
	let saving = $state(0);

	/** How many changes are on their way to the backup */
	let sending = $state(0);
	/** How the last of them fared */
	let outcome = $state<BackupOutcome>();

	/** They go there one after the other, so the last one to answer is the latest */
	async function follow(sent: Promise<BackupOutcome> | undefined) {
		if (!sent) return;
		sending++;
		outcome = await sent;
		sending--;
	}

	/** Has the backup looked at again, and sent what it lacks. */
	const recheck = () => follow(catchUpWithBackup(exportedFuiz, id, db));

	// Nothing was changed yet, so while this goes on there is nothing to say
	$effect(() => {
		const opening = backup;
		untrack(async () => {
			const found = await opening;
			// A change made since has its own answer
			if (sending === 0) outcome ??= found;
		});
	});

	let saved = $derived(
		saveState({
			unsaved,
			storing: pending || saving > 0,
			sending: sending > 0,
			hasBackup: db.remote ? true : asking ? undefined : false,
			outcome
		})
	);
	/** Whether another version may be stored by now than the one known here */
	let behind = false;

	/** The version stored last as far as is known here, and what it says, in the questions of here */
	let stored = untrack(() => exportedFuiz);
	let base = untrack(() => plainCopy(config));
	/** What came before that, the newest first. A tab that closes can store over a version it never saw. */
	let earlier: { versionId: number; quiz: typeof base }[] = [];

	function know(version: ExportedFuiz, quiz: typeof base) {
		earlier = [{ versionId: stored.versionId, quiz: base }, ...earlier.slice(0, 19)];
		stored = version;
		base = quiz;
	}

	/** Another tab's version that this one can't take in, to keep with the next save */
	let aside: ExportedFuiz | undefined;

	/** Whether the editor was left, and only what isn't stored yet keeps it going */
	let left = false;
	let retryTimer: ReturnType<typeof setTimeout> | undefined;
	onDestroy(() => {
		left = true;
	});

	/** While a question is dragged, a stand-in marks where it would land */
	const isDragging = () => config.slides.some((slide) => 'isDndShadowItem' in slide);

	/**
	 * Stores the quiz as it is now. When another tab stored it in the meantime, its changes are
	 * taken in first. That can't be waited for when `closing`.
	 */
	async function save(closing = false) {
		if (!closing && !left && isDragging()) {
			updateStorage();
			return;
		}
		pending = false;
		saving++;
		const now = plainCopy(config);
		const keeping = aside;
		const replaces = markOf(exportedFuiz);
		const next = {
			...exportedFuiz,
			versionId: exportedFuiz.versionId + 1,
			lastEdited: Date.now(),
			config: removeIds(now)
		};
		// Another save can follow before this one is done
		exportedFuiz = next;
		const tellTabs = (kept?: string) =>
			tabs?.postMessage({ version: next.versionId, kept } satisfies EditorMessage);
		try {
			let title: string | undefined;
			if (closing) {
				const storing = updateCreation(id, next, db);
				tellTabs();
				await storing;
				// The page can come back as it was, with the answer to what it sent lost
				if (db.remote) recheck();
			} else {
				const known = db;
				const { done, kept, backup } = await replaceCreation(id, next, db, replaces, keeping);
				if (!done) {
					pending = true;
					behind = true;
					return;
				}
				title = kept;
				// The backup may have been found just while this was being stored
				if (backup || known.remote === db.remote) follow(backup);
				else recheck();
				if (aside === keeping) aside = undefined;
			}
			know(next, now);
			unsaved = false;
			reopened = false;
			if (title) noteKept([title]);
			tellTabs(title);
		} catch (error) {
			console.error('Failed to save the quiz', error);
			pending = true;
			clearTimeout(retryTimer);
			const isFull = error instanceof DOMException && error.name === 'QuotaExceededError';
			if (isFull || reopened) {
				unsaved = true;
				// Room may have been made since
				retryTimer = setTimeout(retry, 10_000);
			} else {
				retryTimer = setTimeout(reopen);
			}
		} finally {
			saving--;
			if (saving === 0) {
				if (pending) exportedFuiz = stored;
				if (behind) catchUp();
			}
		}
	}

	/** Whether the storage was opened again since the last save that worked */
	let reopened = false;

	/** Browsers close it at times, as Safari does on a phone that was put away for a while. */
	async function reopen() {
		reopened = true;
		try {
			db = { ...db, local: (await loadLocalOnly()).local };
		} catch (error) {
			console.error('Failed to open the storage again', error);
		}
		retry();
	}

	async function retry() {
		// Deleted from the list, it stays deleted
		if (left && !(await getCreation(id, db).catch(() => undefined))) return;
		if (pending) save();
	}

	const updateStorage = debounce(save, 500);

	/** Whether the quiz as it is now came from storage, and so has nothing to save */
	let adopted = false;

	/** What the other version is called when this quiz was also changed on another device or tab */
	let kept = $state<string[]>([]);

	function noteKept(titles: string[] = []) {
		kept = [...new Set([...kept, ...takeKept(id), ...titles])];
	}

	let catching = false;
	/** Takes in what another tab has stored since, or what came from another device. */
	async function catchUp() {
		behind = true;
		if (catching) return;
		catching = true;
		try {
			// Once saves on their way are done, they come back here
			while (behind && saving === 0) {
				behind = false;
				await takeIn();
			}
		} catch (error) {
			console.error('Failed to look for another version', error);
			if (pending) {
				unsaved = true;
				clearTimeout(retryTimer);
				retryTimer = setTimeout(retry, 10_000);
			}
		} finally {
			catching = false;
		}
	}

	/**
	 * Makes the changes of the version that is stored to the one here, also to every state that
	 * undoing goes back to, so that it takes back only what was done here. Of what was changed in
	 * both, the one here stays in its place, and theirs is kept as a quiz of its own.
	 */
	async function takeIn() {
		noteKept();
		const known = stored;
		const theirs = await getCreation(id, db);
		if (!theirs || markOf(theirs) === markOf(stored)) {
			if (pending && saving === 0) updateStorage();
			return;
		}
		if (saving > 0 || stored !== known) {
			behind = true;
			return;
		}
		if (!left && isDragging()) {
			setTimeout(catchUp, 300);
			return;
		}
		recordStep.flush();
		// One that counts no further than the last was made from a version before it
		const isBehind = theirs.versionId <= stored.versionId && theirs.from === stored.from;
		const from = isBehind
			? earlier.find(({ versionId }) => versionId < theirs.versionId)?.quiz
			: undefined;
		const change = changeOf(from ?? base, theirs.config);
		const here = plainCopy(config);
		const { quiz, apart } = applyChange(change, here);
		steps = amend(steps, (state) => applyChange(change, state).quiz);
		know(theirs, change.after);
		exportedFuiz = theirs;
		if (apart) aside = theirs;
		if (!same(quiz, here)) {
			adopted = true;
			const open = config.slides.at(selectedSlideIndex)?.id;
			// The questions that stay the same are not put together anew
			const current = new Map(here.slides.map((slide, i) => [slide, config.slides[i]]));
			await step(() => {
				config = { ...quiz, slides: quiz.slides.map((slide) => current.get(slide) ?? slide) };
				const at = quiz.slides.findIndex((slide) => slide.id === open);
				selectedSlideIndex =
					at === -1 ? Math.max(0, Math.min(selectedSlideIndex, quiz.slides.length - 1)) : at;
			}, false);
		}
		// Then it has nothing of what was stored here in the meantime
		if (pending || apart || from) save();
		// Whoever stored it sends it too, but only the backup knows whether it got there
		else if (db.remote && sending === 0) recheck();
	}

	onMount(() => {
		tabs = new BroadcastChannel(`fuiz-quiz-${id}`);
		tabs.onmessage = ({ data }: MessageEvent<EditorMessage>) => {
			if (data === 'save') {
				updateStorage.flush();
				return;
			}
			if (data.kept) noteKept([data.kept]);
			catchUp();
		};
		return () => {
			// What is saved on the way out is still told to the others
			setTimeout(() => {
				tabs?.close();
				tabs = undefined;
			}, 1000);
		};
	});

	let steps = $state.raw(begin(plainCopy(config)));
	/** Whether a word is being composed, as in Chinese, whose letters so far are no step */
	let composing = false;
	/** Typing in one go is undone in one go. */
	const recordStep = debounce(() => {
		if (composing) return;
		if (isDragging()) return;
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
		selectedSlideIndex = whereChanged(now.slides, step.slides, selectedSlideIndex);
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
		const slide = config.slides.at(selectedSlideIndex)?.id;
		go();
		if (at === -1) return;
		await tick();
		const isSameSlide = slide === config.slides.at(selectedSlideIndex)?.id;
		const after = all();
		const changed = after.findIndex((element, i) => text(element) !== texts[i]);
		const next =
			(follow && isSameSlide && changed !== -1 && after[changed]) ||
			after[Math.min(at, after.length - 1)];
		const written = field(next);
		// Untouched, also a word being composed in it
		if (next === focused && isSameSlide && written?.value === texts[at]) return;
		next?.focus();
		if (!written) return;
		if (!isSameSlide) {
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
					if (!pending) pendingSince = Date.now();
					pending = true;
					updateStorage();
					// The next page is about to read it, or somebody types on and on without a pause
					if (navigating.to || Date.now() - pendingSince > 3000) updateStorage.flush();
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
	ononline={() => {
		if (outcome === 'failed') recheck();
	}}
	onpagehide={() => {
		// Also when it is on its way: nothing here gets to answer any more
		if (pending || saving > 0) save(true);
	}}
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
		onshare={onShare}
		ondownload={onDownload}
		{problems}
		onproblem={(slide) => main?.showProblem(slide)}
		{history}
		{saved}
		{db}
		onretry={recheck}
	/>
	{#if unsaved || downloadFailed}
		<div class="problem" role="alert">
			<ErrorMessage errorMessage={unsaved ? m.changes_not_saved() : m.download_failed()} />
		</div>
	{/if}
	<p class={['kept', { empty: kept.length === 0 }]} role="status">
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
		min-height: calc(100dvh - var(--safe-y));
		background: var(--surface);
		display: flex;
		flex-direction: column;
	}

	.kept {
		margin: 0;
		padding: 0.5em 0.7em;
		background: var(--surface-container-low);
		font-size: 0.85em;
		text-align: center;
		overflow-wrap: anywhere;
	}

	.kept.empty {
		padding: 0;
	}

	.problem {
		position: sticky;
		top: var(--safe-top);
		z-index: 1;
		padding: 0.4em 0.7em;
		background: var(--surface-container-low);
	}
</style>
