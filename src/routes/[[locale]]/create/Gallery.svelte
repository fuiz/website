<script lang="ts">
	import { tick } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { moveItems } from '$lib/animation/moveItems.svelte';
	import {
		downloadFuiz,
		downloadFuizzes,
		downloadSpreadsheetTemplate,
		type ImportProblems,
		loadFuizzes,
		type ShareResult,
		shareAndCopyURL
	} from '$lib/clientOnly';
	import ConfirmationDialog from '$lib/feedback/ConfirmationDialog.svelte';
	import EmptyState from '$lib/feedback/EmptyState.svelte';
	import LoadingCircle from '$lib/feedback/LoadingCircle.svelte';
	import TypicalPage from '$lib/layout/TypicalPage.svelte';
	import { listNames } from '$lib/listNames';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime';
	import {
		addCreation,
		type CreationId,
		type Database,
		deleteCreation,
		generateUuid,
		getCreation,
		getLocalCreations,
		type InternalReport,
		type ReportId
	} from '$lib/storage';
	import { matchesSearch, SEARCHABLE } from '$lib/titleSearch';
	import { type Creation, getMedia, type IdlessFullFuizConfig, type Media } from '$lib/types';
	import FancyAnchorButton from '$lib/ui/FancyAnchorButton.svelte';
	import FancyButton from '$lib/ui/FancyButton.svelte';
	import IconButton from '$lib/ui/IconButton.svelte';
	import OverflowMenu from '$lib/ui/OverflowMenu.svelte';
	import QuietButton from '$lib/ui/QuietButton.svelte';
	import Textfield from '$lib/ui/Textfield.svelte';
	import { isNotUndefined, isolate, toSorted } from '$lib/util';
	import DeleteOutline from '~icons/ui/bin';
	import Books from '~icons/ui/books';
	import SelectAllIcon from '~icons/ui/checkboxes';
	import Close from '~icons/ui/close';
	import CloudDoneOutline from '~icons/ui/cloud-check';
	import CloudOffOutline from '~icons/ui/cloud-off';
	import CloudSyncOutline from '~icons/ui/cloud-sync';
	import BackupOutline from '~icons/ui/cloud-up';
	import Download from '~icons/ui/download';
	import DrawingPencil from '~icons/ui/drawing-pencil';
	import FolderOpenOutline from '~icons/ui/folder';
	import QuestionCards from '~icons/ui/question-cards';
	import Refresh from '~icons/ui/refresh';
	import Search from '~icons/ui/search';
	import GalleryCreation from './GalleryCreation.svelte';

	let {
		creations = $bindable(),
		pendingCreations = $bindable(),
		term = $bindable(''),
		reports = [],
		syncing = false,
		syncFailed = false,
		signedOut = false,
		kept = [],
		onsync,
		db,
		showShare
	}: {
		creations: Creation[];
		pendingCreations?: Creation[];
		/** What is searched for */
		term?: string;
		reports?: [ReportId, InternalReport][];
		syncing?: boolean;
		syncFailed?: boolean;
		signedOut?: boolean;
		kept?: string[];
		onsync: () => void;
		db: Database;
		showShare?: boolean;
	} = $props();

	/** How many saved reports each quiz has, keyed by the quiz's `uniqueId`. */
	let reportCounts = $derived(
		reports.reduce((counts, [, report]) => {
			if (report.fuizUniqueId) {
				counts.set(report.fuizUniqueId, (counts.get(report.fuizUniqueId) ?? 0) + 1);
			}
			return counts;
		}, new Map<string, number>())
	);

	async function applyPending() {
		// Read again, as quizzes may have been added or deleted here since the sync
		creations = await getLocalCreations(db, creations);
		pendingCreations = undefined;
	}

	let searchable = $derived(creations.length >= SEARCHABLE);
	let sortedCreations = $derived(toSorted(creations, (a, b) => b.lastEdited - a.lastEdited));
	/** Those that match the search. The others are only hidden: with hundreds, putting them
	    together again would hold up whoever is typing. */
	/** Back to the field, as the button that did it is gone. */
	function clearSearch() {
		term = '';
		document.getElementById('search')?.focus();
	}

	let shown = $derived(
		searchable && term.trim()
			? sortedCreations.filter((c) => matchesSearch(c.title.trim() || m.untitled(), term.trim()))
			: sortedCreations
	);

	let shownIds = $derived(new Set(shown.map((c) => c.id)));

	/** Whether a quiz just started or opened from a file could not be stored */
	let notSaved = $state(false);
	/** What else went wrong just now */
	let failure = $state<string>();

	const backupProvider = $derived(
		db.availableProviders.find(({ provider }) => provider.name === db.remote?.name)?.provider
	);
	const here = () => window.location.pathname + window.location.search;

	/** A double click makes one quiz, not two. */
	let making = false;

	async function newCreation() {
		if (making) return;
		making = true;
		const newSlide = {
			lastEdited: Date.now(),
			uniqueId: generateUuid(),
			versionId: 0,
			config: {
				title: m.untitled(),
				slides: []
			}
		};

		notSaved = false;
		let id: CreationId;
		try {
			id = await addCreation(newSlide, db);
		} catch (error) {
			console.error('Failed to save the quiz', error);
			notSaved = true;
			making = false;
			return;
		}

		// It is in the list on coming back; here it would only flash up on the way to the editor
		try {
			await goto(resolve(localizeHref(`/quiz/${id}/edit`)));
		} finally {
			making = false;
		}
	}

	let grid = $state<HTMLElement>();
	const motion = moveItems(
		() => shown,
		() => grid
	);
	/** For a change that isn't news, like the search as it was left */
	export const skipNextMove = () => motion.skipNext();
	let heading = $state<HTMLElement>();

	async function deleteQuizzes(ids: CreationId[]) {
		failure = undefined;
		const position = shown.findIndex((c) => ids.includes(c.id));
		// A backup that can't be reached shouldn't keep them on screen
		const done = Promise.all(ids.map((id) => deleteCreation(id, db)));
		creations = creations.filter((c) => !ids.includes(c.id));
		selectedIds = selectedIds.filter((s) => !ids.includes(s));
		// The button that had the focus is gone; the quiz that took its place gets it
		await tick();
		const links = grid?.querySelectorAll<HTMLElement>('.card:not([hidden]) a.main') ?? [];
		(links[Math.min(position, links.length - 1)] ?? heading)?.focus({ preventScroll: true });
		try {
			await done;
		} catch (error) {
			console.error('Failed to delete', error);
			failure = m.delete_failed();
			creations = await getLocalCreations(db);
		}
	}

	let deleteDialog = $state<ConfirmationDialog>();
	let toDelete = $state<{ id: CreationId; title: string }>({ id: 0, title: '' });

	let selectedIds = $state<CreationId[]>([]);
	/** Only those in sight: neither gone, as after a sync, nor left out by the search */
	let selected = $derived(selectedIds.filter((id) => shown.some((c) => c.id === id)));
	let selecting = $derived(selected.length > 0);

	let selectionBar = $state<HTMLElement>();
	let clearButton = $state<HTMLButtonElement>();
	let lastToggled: CreationId | undefined;

	function toggle(id: CreationId) {
		lastToggled = id;
		selectedIds = selected.includes(id) ? selected.filter((s) => s !== id) : [...selected, id];
	}

	let allSelected = $derived(shown.length > 0 && selected.length === shown.length);

	/** Whether the keyboard is in the bar, some of which is about to go away */
	const keyboardInBar = () => !!selectionBar?.querySelector(':focus-visible');

	function selectAll() {
		const moveFocus = keyboardInBar();
		selectedIds = shown.map((c) => c.id);
		if (moveFocus) clearButton?.focus();
	}

	async function clearSelection() {
		const moveFocus = keyboardInBar();
		selectedIds = [];
		if (!moveFocus) return;
		await tick();
		const tile = grid?.querySelector<HTMLElement>(`[data-fuiz="${lastToggled}"] .select`);
		(tile ?? heading)?.focus({ preventScroll: true });
	}

	let bulkDeleteDialog = $state<ConfirmationDialog>();

	/** What the dialog is about, which stays put while it fades out. */
	let idsToDelete = $state<CreationId[]>([]);

	function onkeydown(event: KeyboardEvent) {
		if (event.key !== 'Escape' || !selecting) return;
		// that closes these first
		if (document.querySelector('dialog[open], :popover-open')) return;
		clearSelection();
	}

	/** One archive rather than a burst of downloads, which browsers throttle or drop. */
	let downloading = false;
	async function downloadSelected() {
		if (downloading) return;
		downloading = true;
		failure = undefined;
		try {
			await downloadAll();
		} catch (error) {
			console.error('Failed to download', error);
			failure = m.download_failed();
		} finally {
			downloading = false;
		}
	}

	async function downloadAll() {
		const creationsToExport = (await Promise.all(selected.map((id) => getCreation(id, db)))).filter(
			isNotUndefined
		);
		if (creationsToExport.length === 0) return;
		failure = undefined;
		try {
			await downloadFuizzes(creationsToExport.map((c) => c.config));
		} catch (error) {
			console.error('Failed to download', error);
			failure = m.download_failed();
			return;
		}
		await clearSelection();
	}

	let logoutDialog = $state<ConfirmationDialog>();

	let fileInput = $state<HTMLInputElement>();
	let dragDepth = $state(0);

	function loadFromInput() {
		if (!fileInput?.files) return;
		const files: File[] = [];
		for (let i = 0; i < fileInput.files.length; i++) {
			const f = fileInput.files.item(i);
			if (f) files.push(f);
		}
		// So that the same file, once fixed, can be picked again.
		fileInput.value = '';
		loadFile(files);
	}

	function onDragEnter(e: DragEvent) {
		if (!e.dataTransfer?.types.includes('Files')) return;
		e.preventDefault();
		dragDepth++;
	}

	function onDragLeave(e: DragEvent) {
		if (!e.dataTransfer?.types.includes('Files')) return;
		e.preventDefault();
		dragDepth = Math.max(0, dragDepth - 1);
	}

	function onDragOver(e: DragEvent) {
		if (!e.dataTransfer?.types.includes('Files')) return;
		e.preventDefault();
		if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
	}

	function onDrop(e: DragEvent) {
		if (!e.dataTransfer?.types.includes('Files')) return;
		e.preventDefault();
		dragDepth = 0;
		const files = Array.from(e.dataTransfer.files);
		if (files.length) loadFile(files);
	}

	let problems = $state<ImportProblems>({ failed: [], withoutPictures: [] });
	let importing = $state(false);
	/** Titles of the quizzes just opened, for those who can't see them appear */
	let imported = $state<string[]>([]);

	/** Files still to open */
	let nextFiles: File[] = [];

	async function loadFile(files: File[]) {
		if (importing) {
			nextFiles.push(...files);
			return;
		}
		importing = true;
		const found: ImportProblems = { failed: [], withoutPictures: [] };
		const titles: string[] = [];
		problems = { failed: [], withoutPictures: [] };
		imported = [];
		notSaved = false;
		failure = undefined;
		// or they might not be among those shown
		term = '';
		try {
			nextFiles = files;
			// Each a moment older than the one before, so they are listed as they were given
			let lastEdited = Date.now();
			// One after the other, as all at once could be more than the memory holds
			for (let file = nextFiles.shift(); file; file = nextFiles.shift()) {
				for (const config of await loadFuizzes(file, file.name, found)) {
					await keep(config, lastEdited--);
					titles.push(config.title.trim() || m.untitled());
				}
			}
		} catch (error) {
			console.error('Failed to save the quiz', error);
			notSaved = true;
		} finally {
			nextFiles = [];
			problems = found;
			imported = titles;
			importing = false;
		}
	}

	async function keep(config: IdlessFullFuizConfig, lastEdited: number) {
		const fuiz = { config, uniqueId: generateUuid(), versionId: 0, lastEdited };
		const id = await addCreation(fuiz, db);
		creations = [
			...creations,
			{
				id,
				uniqueId: fuiz.uniqueId,
				lastEdited,
				title: config.title,
				slidesCount: config.slides.length,
				media: config.slides.reduce<Media | undefined>((p, c) => p || getMedia(c), undefined)
			}
		];
	}

	async function onDownload(id: CreationId) {
		failure = undefined;
		try {
			const creation = await getCreation(id, db);
			if (creation) await downloadFuiz(creation.config);
		} catch (error) {
			console.error('Failed to download', error);
			failure = m.download_failed();
		}
	}

	async function onShare(id: CreationId): Promise<ShareResult> {
		return await shareAndCopyURL(
			getCreation(id, db).then((creation) => {
				if (!creation) throw new Error('the quiz is gone');
				return creation.config;
			})
		);
	}
</script>

<!-- The whole window, as a file let go of outside the page's box would open in its place -->
<svelte:window
	ondragenter={onDragEnter}
	ondragleave={onDragLeave}
	ondragover={onDragOver}
	ondrop={onDrop}
	{onkeydown}
/>

<TypicalPage>
	<input
		bind:this={fileInput}
		class="hidden-input"
		type="file"
		id="config"
		accept="application/toml, .toml, application/x-zip, .zip, .xlsx, .csv, .tsv, text/csv, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
		name="config"
		multiple
		onchange={loadFromInput}
	/>
	<div
		class={['page', { dragging: dragDepth > 0 }]}
	>
		<header class="hero">
			<h1>{m.create_title()}</h1>
			<p class="tagline">{m.create_desc()}</p>
		</header>

		<section class="recent">
			<div class={['recent-header', { selecting, bare: !creations.length }]}>
				<h2 class={{ 'sr-only': !creations.length }} tabindex="-1" bind:this={heading}>{m.recent_fuizzes()}</h2>
				<div class="actions">
					{#if reports.length}
						<!-- Reports live on each quiz's own page; this catches the ones whose quiz was
						     deleted or that were joined by code. -->
						<a class="all-reports" href={resolve(localizeHref('/reports'))}>{m.all_reports()}</a>
					{/if}
					{#if pendingCreations}
						<IconButton alt={m.refresh_creations()} onclick={applyPending}>
							<Refresh />
						</IconButton>
					{/if}
					{#each db.availableProviders as { provider } (provider.name)}
						{#if db.remote?.name === provider.name}
							{#if syncing}
								<span class="syncing-icon" role="img" title={m.syncing()} aria-label={m.syncing()}>
									<CloudSyncOutline />
								</span>
							{:else}
								<IconButton
									alt={syncFailed
										? m.log_out()
										: m.backed_up_to({ provider: provider.displayName })}
									onclick={() => logoutDialog?.open()}>
									{#if syncFailed}<CloudOffOutline />{:else}<CloudDoneOutline />{/if}
								</IconButton>
							{/if}
						{:else}
							<IconButton
								alt={m.backup_to({ provider: provider.displayName })}
								onclick={() => provider.login(here())}
							>
								<BackupOutline />
							</IconButton>
						{/if}
					{/each}
					<div class="action">
						<OverflowMenu
							id="import-menu"
							label={m.open_file()}
							items={[
								{
									label: m.open_a_file(),
									hint: 'Fuiz, Kahoot, Quizizz, Excel',
									icon: FolderOpenOutline,
									onclick: () => fileInput?.click()
								},
								{
									label: m.spreadsheet_template(),
									hint: '.xlsx',
									icon: Download,
									onclick: () => downloadSpreadsheetTemplate('Fuiz')
								}
							]}
						>
							{#snippet trigger()}
						<QuietButton popovertarget="import-menu" disabled={importing}>
							{#if importing}
								<span class="busy"><LoadingCircle borderWidth={2} /></span>
							{:else}
								<FolderOpenOutline height="1.2em" width="1.2em" />
							{/if}
							{m.open_file()}
						</QuietButton>
							{/snippet}
						</OverflowMenu>
					</div>
					{#if creations.length}
						<div class="action">
							<FancyButton onclick={newCreation}>
								<span class="new">
									<DrawingPencil height="1.2em" width="1.2em" />
									{m.start_blank()}
								</span>
							</FancyButton>
						</div>
					{/if}
				</div>
			</div>
			<div class={['selbar-wrap', { open: selecting }]} inert={!selecting} bind:this={selectionBar}>
				<div class="selbar">
					<button type="button"
						class="clear"
						title={m.clear_selection()}
						bind:this={clearButton}
						onclick={clearSelection}
					>
						<Close height="1.1em" width="1.1em" />
						<span>{m.clear_selection()}</span>
					</button>
					<span class="count" role="status">{m.selected_count({ count: selected.length })}</span>
					{#if !allSelected}
						<button type="button" class="clear" title={m.select_all()} onclick={selectAll}>
							<SelectAllIcon height="1.1em" width="1.1em" />
							<span>{m.select_all()}</span>
						</button>
					{/if}
					<div class="selactions">
						<IconButton alt={m.download()} padding="0.35em" onclick={downloadSelected}>
							<Download />
						</IconButton>
						<IconButton
							alt={m.delete_confirm()}
							padding="0.35em"
							onclick={() => {
								idsToDelete = selected;
								bulkDeleteDialog?.open();
							}}
						>
							<DeleteOutline />
						</IconButton>
					</div>
				</div>
			</div>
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
			{#if failure}
				<p class="problem" role="alert">{failure}</p>
			{/if}
			{#if notSaved}
				<p class="problem" role="alert">{m.quiz_not_saved()}</p>
			{/if}
			{#if problems.failed.length > 0}
				<p class="problem" role="alert">
					{m.files_without_quiz({ files: listNames(problems.failed) })}
				</p>
			{/if}
			{#if problems.withoutPictures.length > 0}
				<p class="problem" role="alert">
					{m.files_missing_images({ files: listNames(problems.withoutPictures) })}
				</p>
			{/if}
			{#if syncFailed && db.remote}
				<p class="problem" role="alert">
					{#if signedOut}
						{m.backup_signed_out({ provider: db.remote.displayName })}
						<button type="button" class="retry" onclick={() => backupProvider?.login(here())}>
							{m.log_in_again()}
						</button>
					{:else}
						{m.backup_failed({ provider: db.remote.displayName })}
						<button type="button" class="retry" onclick={onsync}>{m.retry()}</button>
					{/if}
				</p>
			{/if}
			<p class={kept.length ? 'said' : 'sr-only'} role="status">
				{kept.length ? m.kept_both_versions({ titles: listNames(kept) }) : ''}
			</p>
			<p class="sr-only" role="status">
				{imported.length ? m.quizzes_imported({ titles: listNames(imported) }) : ''}
			</p>
			<p class="sr-only" role="status">
				{creations.length && !shown.length ? m.no_quizzes_found() : ''}
			</p>
			{#if creations.length && !shown.length}
				<EmptyState icon={Search} title={m.no_quizzes_found()} quiet>
					{#snippet actions()}
						<div><QuietButton onclick={clearSearch}>{m.clear_search()}</QuietButton></div>
					{/snippet}
				</EmptyState>
			{/if}
			{#if creations.length}
				<div class="grid" bind:this={grid}>
					{#each sortedCreations as { id, uniqueId, title, lastEdited, slidesCount, media } (id)}
						<GalleryCreation
							hidden={!shownIds.has(id)}
							{id}
							{title}
							{lastEdited}
							{slidesCount}
							{media}
							{showShare}
							{selecting}
							selected={selected.includes(id)}
							ontoggle={() => toggle(id)}
							reportCount={reportCounts.get(uniqueId) ?? 0}
							ondelete={() => {
								toDelete = { id, title: title.trim() || m.untitled() };
								deleteDialog?.open();
							}}
							onplay={() => goto(resolve(localizeHref(`/quiz/${id}/host`)))}
							ondownload={() => onDownload(id)}
							onshare={() => onShare(id)}
						/>
					{/each}
				</div>
			{:else}
				<!-- With a backup, there may be some on their way. -->
				<EmptyState
					icon={syncing ? CloudSyncOutline : QuestionCards}
					title={syncing ? m.syncing() : m.no_quizzes_yet()}
					detail={syncing ? undefined : m.library_lede()}
				>
					{#snippet actions()}
						<div>
							<FancyButton onclick={newCreation}>
								<span class="new">
									<DrawingPencil height="1.2em" width="1.2em" />
									{m.start_blank()}
								</span>
							</FancyButton>
						</div>
						<div>
							<FancyAnchorButton palette="ghost" href={resolve(localizeHref('/library'))}>
								<span class="new">
									<Books height="1.2em" width="1.2em" />
									{m.browse_library()}
								</span>
							</FancyAnchorButton>
						</div>
					{/snippet}
				</EmptyState>
			{/if}
		</section>

	</div>
</TypicalPage>

<ConfirmationDialog
	bind:this={deleteDialog}
	title={m.delete_forever()}
	message={m.delete_quiz_message({ title: isolate(toDelete.title) })}
	confirmText={m.delete_confirm()}
	onConfirm={() => deleteQuizzes([toDelete.id])}
/>

<ConfirmationDialog
	bind:this={bulkDeleteDialog}
	title={m.delete_forever()}
	message={m.delete_selected_message({ count: idsToDelete.length })}
	confirmText={m.delete_confirm()}
	onConfirm={() => deleteQuizzes(idsToDelete)}
/>

<ConfirmationDialog
	bind:this={logoutDialog}
	title={m.log_out_confirm_title()}
	message={m.log_out_confirm_message()}
	confirmText={m.log_out()}
	onConfirm={() => db.remote?.logout(here())}
/>

<style>
	/*
	 * Takes no room of its own: the bar reaches up from here over the buttons above, so the
	 * quizzes stay where they are as the first is selected, and the next click still lands.
	 * Scrolled down, it holds on to the top of the window.
	 */
	.selbar-wrap {
		--bar: 2.1em;
		position: sticky;
		top: calc(var(--safe-top) + var(--bar) + 0.4em);
		z-index: 5;
		height: 0;
		/* The gap of the column, which this shouldn't add to */
		margin-top: -0.6em;
		opacity: 0;
		transition: opacity var(--quick) var(--ease-out);
	}

	.selbar-wrap.open {
		opacity: 1;
	}

	/* Without the label beside them, while there are no quizzes */
	.recent-header .actions {
		margin-inline-start: auto;
	}

	.recent-header.selecting {
		visibility: hidden;
	}

	@media (prefers-reduced-motion: reduce) {
		.selbar-wrap {
			transition: none;
		}
	}

	.selbar {
		position: absolute;
		inset-inline: 0;
		bottom: 0;
		min-height: var(--bar);
		box-sizing: border-box;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.6em;
		background: var(--primary);
		color: var(--on-primary);
		border-radius: 0.6em;
		padding: 0.1em 0.5em;
	}

	.clear {
		display: flex;
		align-items: center;
		gap: 0.3em;
		font: inherit;
		font-weight: 700;
		font-size: 0.85em;
		color: inherit;
		background: none;
		border: none;
		border-radius: 0.4em;
		padding: 0.25em 0.35em;
		cursor: pointer;
	}

	.clear:where(:hover, :focus-visible) {
		background: color-mix(in srgb, var(--on-primary) 18%, transparent);
	}

	.count {
		flex: 1;
		font-size: 0.8em;
		opacity: 0.85;
		font-variant-numeric: tabular-nums;
	}

	.selbar .clear :global(svg) {
		flex: none;
	}

	.selactions {
		display: flex;
		gap: 0.15em;
	}

	/* One line on a phone: the icons say it, and their titles name them. */
	@media (max-width: 30em) {
		.selbar {
			gap: 0.3em;
		}

		.selbar .clear span {
			display: none;
		}

		.selbar .clear {
			font-size: 1em;
			padding: 0.35em;
		}
	}

	.hidden-input {
		display: none;
	}

	.page {
		position: relative;
		max-width: 90ch;
		margin: 0 auto;
		padding: 0 0.6em 2em;
	}

	.hero {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.5em;
		padding: 2em 0 1.5em;
		text-align: center;
	}

	.hero h1 {
		margin: 0;
		font-family: var(--alternative-font);
		font-size: clamp(min(2em, 9.6vw), 5vw, 2.75em);
		line-height: 1.1;
		letter-spacing: -0.01em;
		text-wrap: balance;
	}

	.tagline {
		margin: 0;
		text-wrap: balance;
		max-width: 50ch;
		opacity: 0.75;
		line-height: 1.4;
	}

	.recent {
		display: flex;
		flex-direction: column;
		gap: 0.6em;
	}

	.problem {
		margin: 0;
		padding: 0.6em 0.8em;
		border-radius: 0.5em;
		background: var(--surface-container);
		color: var(--danger);
		overflow-wrap: anywhere;
	}

	.said {
		margin: 0;
		padding: 0.6em 0.8em;
		border-radius: 0.5em;
		background: var(--surface-container);
		overflow-wrap: anywhere;
	}

	.retry {
		padding: 0.1em 0.2em;
		border: none;
		border-radius: 0.3em;
		background: none;
		font: inherit;
		font-weight: 700;
		color: inherit;
		text-decoration: underline;
		cursor: pointer;
	}

	.retry:focus-visible {
		outline: 2px solid currentColor;
	}

	.busy {
		width: 1.2em;
		height: 1.2em;
		flex: none;
	}

	.recent-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5em;
	}

	.all-reports {
		align-self: center;
		font-size: 0.8em;
		color: inherit;
		opacity: 0.7;
		white-space: nowrap;
		margin-inline-end: 0.2em;
	}

	.recent-header h2 {
		font-family: var(--main-font);
		font-size: 1em;
		font-weight: 700;
		margin: 0;
		opacity: 0.65;
		outline: none;
	}

	.actions {
		display: flex;
		align-items: center;
		gap: 0.4em;
		flex-wrap: wrap;
	}

	.action {
		display: flex;
		width: max-content;
		margin-inline-start: 0.4em;
		font-size: 0.9em;
	}

	.new {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.35em;
		padding: 0 0.5em;
		white-space: nowrap;
	}

	.new :global(svg) {
		flex: none;
	}

	/* The heading keeps the small controls beside it, and the two buttons share a line
	   of their own below. */
	/* The longest translations need the second row up to here. */
	@media (max-width: 44em) {
		.recent-header {
			flex-wrap: wrap;
			gap: 0.25em 0.4em;
		}

		.recent-header h2 {
			margin-inline-end: auto;
		}

		.actions {
			display: contents;
		}

		/* The bar covers the row of buttons, and leaves what is above it */
		.recent-header.selecting {
			visibility: visible;
		}

		.recent-header.selecting .action {
			visibility: hidden;
		}

		.recent-header:not(.bare)::after {
			content: '';
			flex-basis: 100%;
			order: 1;
		}

		.recent-header:not(.bare) .action {
			order: 2;
			/* The longer label gets the wider button, so both stay on one line */
			flex: 1 0 auto;
			margin: 0;
			white-space: nowrap;
		}
	}

	/* The longest heading and link still share a line with the icon */
	@media (max-width: 21em) {
		.recent-header {
			column-gap: 0.25em;
		}

		.recent-header h2 {
			font-size: 0.9em;
		}
	}

	.syncing-icon {
		display: inline-flex;
		animation: pulse 1.4s ease-in-out infinite;
	}

	@keyframes pulse {
		0%,
		100% {
			opacity: 1;
		}
		50% {
			opacity: 0.4;
		}
	}

	/* Never fewer than two in a row, or on a phone each quiz fills the screen. */
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(18ch, 50% - 0.25em), 1fr));
		gap: 0.5em;
	}

	.page.dragging::after {
		content: '';
		position: fixed;
		inset: 0;
		pointer-events: none;
		background: color-mix(in srgb, var(--primary) 8%, transparent);
		border: 0.3em dashed var(--primary);
		border-radius: 0.4em;
		z-index: 1000;
	}
</style>
