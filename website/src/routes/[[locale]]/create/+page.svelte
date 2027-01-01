<script lang="ts">
	import { onDestroy, tick } from 'svelte';
	import { env } from '$env/dynamic/public';
	import { askToKeep, isApp } from '$lib/browser/browserStorage';
	import Loading from '$lib/feedback/Loading.svelte';
	import StorageBlocked from '$lib/feedback/StorageBlocked.svelte';
	import { noteOwnQuizzes } from '$lib/landing/ownQuizzes';
	import { captureList, type ListPlace, returnTo } from '$lib/navigation/listPlace';
	import { keepOffline } from '$lib/offline/register';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime';
	import {
		BackupSignedOut,
		type Database,
		getLocalCreations,
		getLocalReports,
		loadDatabase,
		loadLocalOnly,
		syncRemote,
		syncRemoteReports,
		takeKept
	} from '$lib/storage';
	import {
		creationsEqual,
		FIRST_PICTURES,
		type GalleryStatus,
		galleryCache
	} from '$lib/storage/galleryCache';
	import type { Snapshot } from './$types';
	import Gallery from './Gallery.svelte';

	let { data } = $props();

	let status = $state<'loading' | 'blocked' | GalleryStatus>(galleryCache.status ?? 'loading');

	let term = $state('');
	let gallery = $state<ReturnType<typeof Gallery>>();

	export const snapshot: Snapshot<ListPlace> = {
		capture: () => captureList(term),
		restore: async (place) => {
			if (place.term) {
				gallery?.skipNextMove();
				term = place.term;
				await tick();
			}
			returnTo(place);
		}
	};

	/** A sync goes on when this page is left, but what it has to say waits for somebody to read it */
	let left = false;
	onDestroy(() => {
		left = true;
	});

	let pendingSync: { cancelled: boolean } | undefined;

	function isGallery(s: typeof status): s is GalleryStatus {
		return typeof s !== 'string';
	}

	async function syncInBackground(db: Database, flag: { cancelled: boolean }) {
		/** Runs one, and says what went wrong: what did come through is shown all the same. */
		const outcome = (sync: Promise<void>) =>
			sync.then(
				() => undefined,
				(error: unknown) => error
			);
		try {
			let problem = await outcome(syncRemote(db));
			if (flag.cancelled || !isGallery(status)) return;
			const fresh = await getLocalCreations(db, status.creations);
			if (flag.cancelled || !isGallery(status)) return;
			const kept = left ? [] : takeKept();
			if (kept.length > 0) status.kept = [...(status.kept ?? []), ...kept];
			if (status.creations.length === 0 || kept.length > 0) {
				// Nothing on screen that new ones could push around, or a line that does so anyway
				// and speaks of one that has to be there
				status.creations = fresh;
				status.pendingCreations = undefined;
			} else if (!creationsEqual(status.creations, fresh)) {
				status.pendingCreations = fresh;
			}

			// Reports have no in-place editing to interrupt, so they refresh without the
			// pending/apply dance that creations need.
			if (!(problem instanceof BackupSignedOut)) {
				problem = (await outcome(syncRemoteReports(db))) ?? problem;
			}
			if (flag.cancelled || !isGallery(status)) return;
			status.reports = await getLocalReports(db);

			if (problem) throw problem;
			status.syncing = false;
		} catch (error) {
			console.error('Failed to sync', error);
			if (flag.cancelled || !isGallery(status)) return;
			status.syncing = false;
			status.syncFailed = true;
			status.signedOut = error instanceof BackupSignedOut;
		}
	}

	/** Fills in the pictures left out at first, which takes long when there are hundreds. */
	async function addPictures(db: Database) {
		if (!isGallery(status) || status.creations.length <= FIRST_PICTURES) return;
		const pictured = await getLocalCreations(db, status.creations);
		if (!isGallery(status)) return;
		const pictures = new Map(pictured.map((creation) => [creation.id, creation]));
		for (const shown of status.creations) {
			const read = pictures.get(shown.id);
			if (read?.lastEdited === shown.lastEdited) shown.media ??= read.media;
		}
	}

	async function loadGallery() {
		if (pendingSync) pendingSync.cancelled = true;
		pendingSync = undefined;

		const flag = { cancelled: false };
		pendingSync = flag;

		// The quizzes are here already, and don't wait for the network to say who is logged in
		const local = await loadLocalOnly();
		const known = isGallery(status) ? status.creations : [];
		const creations = await getLocalCreations(local, known, FIRST_PICTURES);
		const reports = await getLocalReports(local).catch((error) => {
			console.error('Failed to read the reports', error);
			return [];
		});
		if (flag.cancelled) return;
		if (isGallery(status)) {
			// shown from the cache: brought up to date in place, before anything is touched
			if (!creationsEqual(status.creations, creations)) status.creations = creations;
			status.pendingCreations = undefined;
			status.reports = reports;
		} else {
			status = { creations, reports, syncing: false, asking: true, db: local };
		}
		status.kept = takeKept();
		galleryCache.status = status;
		addPictures(local).catch((error) => console.error('Failed to read the pictures', error));

		const db = await loadDatabase();
		if (flag.cancelled) return;
		status.db = db;
		status.asking = false;
		status.syncing = !!db.remote;
		status.syncFailed = false;
		status.signedOut = false;
		if (db.remote) await syncInBackground(db, flag);
	}

	/** Quizzes may have been made, renamed or deleted in another tab in the meantime. */
	async function catchUp() {
		if (document.visibilityState !== 'visible' || !isGallery(status)) return;
		try {
			const shown = status;
			const creations = await getLocalCreations(shown.db, shown.creations);
			if (!creationsEqual(shown.creations, creations)) {
				shown.creations = creations;
				shown.pendingCreations = undefined;
			}
			shown.reports = await getLocalReports(shown.db);
		} catch (error) {
			console.error('Failed to read the quizzes again', error);
		}
	}

	/** Also once there is a connection again, for what was changed without it */
	function load() {
		loadGallery().catch((error) => {
			console.error('Failed to read the quizzes', error);
			if (!isGallery(status)) status = 'blocked';
		});
	}

	$effect(load);

	$effect(() => {
		if (isGallery(status)) noteOwnQuizzes(status.creations.length);
	});

	// Not before there is something to keep
	let hasQuizzes = $derived(isGallery(status) && status.creations.length > 0);
	$effect(() => {
		if (hasQuizzes) askToKeep();
		if (hasQuizzes || isApp()) keepOffline();
	});

	const title = m.create_title();
	const description = m.create_desc();
</script>

<svelte:window ononline={load} />
<svelte:document onvisibilitychange={catchUp} />

<svelte:head>
	<title>{title}</title>
	<meta property="og:title" content={title} />
	<meta name="description" content={description} />
	<meta property="og:description" content={description} />
	<link rel="canonical" href={localizeHref(`${env.PUBLIC_PLAY_URL}/create`)} />
</svelte:head>

{#if status === 'loading'}
	<Loading />
{:else if status === 'blocked'}
	<StorageBlocked />
{:else}
	<Gallery
		bind:this={gallery}
		bind:term
		bind:creations={status.creations}
		bind:pendingCreations={status.pendingCreations}
		reports={status.reports}
		asking={status.asking}
		syncing={status.syncing}
		syncFailed={status.syncFailed}
		signedOut={status.signedOut}
		kept={status.kept}
		onsync={loadGallery}
		db={status.db}
	/>
{/if}
