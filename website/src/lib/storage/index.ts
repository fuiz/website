import objectHash from 'object-hash';
import { canonicalize } from '$lib/quiz/canonicalize';
import {
	allMedia,
	type Base64Media,
	type Creation,
	type GenericIdlessFuizConfig,
	getMedia,
	type IdlessFullFuizConfig,
	type Media,
	type Modify,
	mapIdlessSlidesMedia,
	mapIdlessSlidesMediaSync
} from '../types';
import { toSorted } from '../util';
import { BackupSignedOut } from './interface';
import { rememberKept } from './keptBoth';
import {
	addCreationLocal,
	addReportLocal,
	deleteCreationLocal,
	deleteReportLocal,
	getAllCreationsLocal,
	getAllReportsLocal,
	getBackedUpLocal,
	getCreationLocal,
	getReportLocal,
	loadLocalDatabase,
	replaceCreationLocal,
	retrieveMediaFromLocal,
	updateCreationLocal,
	updateReportLocal
} from './local';
import { asCopy, deleteThere, rememberDeleted, settleHere } from './quizSync';
import { type RemoteSync, type RemoteSyncProvider, retrieveRemoteSync } from './remoteStorage';
import { deletedHere, sending } from './utils';
import type { Mark } from './versions';

export { BackupSignedOut } from './interface';
export { takeKept } from './keptBoth';
export type { EditorMessage } from './local';
export { type Mark, markOf } from './versions';

export type LocalDatabase = IDBDatabase;
export type CreationId = number;
export type ReportId = number;

/**
 * How a set of players performed in one hosted game.
 *
 * `fuizUniqueId` is the relational link back to the creation it was played from, but the
 * question titles are snapshotted alongside it: the quiz may be edited, deleted, or never
 * have been local at all (joined by code, opened from a share link), and the report still
 * has to render. `fuizVersionId` records which version was played so a later drift can be
 * flagged rather than silently misattributed.
 */
export type ReportBody = {
	title: string;
	playedAt: number;
	gameCode?: string;
	fuizUniqueId?: string;
	fuizVersionId?: number;
	playerCount: number;
	/**
	 * `pointsAwarded` is what the question could award at most. A report that
	 * omits it is read as scored, which fills every cell of its sheet.
	 */
	questions: { title: string; correct: number; wrong: number; pointsAwarded?: number }[];
	results: [string, number[]][];
	teams?: [string, string[]][];
	/**
	 * What each player actually said, one entry per question, in the slide's own
	 * phrasing: the picked option, the typed sentence, the slider value with its
	 * unit. Absent when no answers were captured, such as a game whose host never
	 * reached a results screen; an empty string means that player skipped that
	 * question.
	 *
	 * Kept beside `results` rather than folded into it because the two answer
	 * different questions: `results` is the gradebook, this is the response log.
	 */
	responses?: [string, string[]][];
};

export type InternalReport = ReportBody & InternalFuizMetadata;

export type Database = {
	local: LocalDatabase;
	remote?: RemoteSync;
	availableProviders: Array<{ provider: RemoteSyncProvider; authenticated: boolean }>;
};

/** What the backup goes by, which has to be saved again with the quiz it came with */
type FromBackup = {
	/** The version from the backup that last took the place of the one here */
	from?: Mark;
	/** For a copy kept of another quiz's version: which one, and the copy's own version then */
	copyOf?: { version: string; versionId: number };
};

export type ExportedFuiz = {
	config: IdlessFullFuizConfig;
} & InternalFuizMetadata &
	FromBackup;

type MediaReference = {
	Image: {
		HashReference: {
			hash: string;
			alt: string;
		};
	};
};

type LooseMediaReference = Base64Media | MediaReference | string;

export type LooseMediaReferencedFuizConfig = GenericIdlessFuizConfig<
	LooseMediaReference | undefined
>;
export type MediaReferencedFuizConfig = GenericIdlessFuizConfig<MediaReference | undefined>;

export type LooseInternalFuiz = {
	config: LooseMediaReferencedFuizConfig;
} & LooseInternalFuizMetadata &
	FromBackup;

export type LooseInternalFuizMetadata = {
	lastEdited: number;
	uniqueId?: string;
	versionId?: number;
};

export type InternalFuiz = {
	config: MediaReferencedFuizConfig;
} & InternalFuizMetadata &
	FromBackup;

export type InternalFuizMetadata = Modify<
	LooseInternalFuizMetadata,
	{
		uniqueId: string;
		versionId: number;
	}
>;

export type InternalFuizMetadataStrings = Modify<
	InternalFuizMetadata,
	{
		lastEdited: string;
		versionId: string;
	}
>;

export function generateUuid(): string {
	return crypto.randomUUID();
}

function hashMedia(media: Base64Media): {
	hash: string;
	alt: string;
	dataUri: string;
} {
	const hash = media.Image.Base64.hash ?? objectHash(media.Image.Base64.data);
	return {
		hash,
		alt: media.Image.Base64.alt,
		dataUri: media.Image.Base64.data
	};
}

/** The quiz as it is stored, its images swapped for references, and those images by hash. */
function internalizeFuiz(fuiz: ExportedFuiz): {
	internal: InternalFuiz;
	images: Map<string, Base64Media>;
} {
	const images = new Map<string, Base64Media>();
	const config = mapIdlessSlidesMediaSync(
		canonicalize(fuiz.config),
		(media: Base64Media | undefined): MediaReference | undefined => {
			if (media === undefined) return undefined;
			const { hash, alt } = hashMedia(media);
			images.set(hash, media);
			return { Image: { HashReference: { hash, alt } } };
		}
	);
	return { internal: { ...fuiz, config }, images };
}

/** The images a quiz still holds itself, by hash, as the oldest ones on this device do. */
export function inlineImages(config: LooseMediaReferencedFuizConfig): Map<string, Base64Media> {
	const images = new Map<string, Base64Media>();
	for (const slide of config.slides) {
		for (const media of allMedia(slide)) {
			if (typeof media === 'string' || !('Base64' in media.Image)) continue;
			const image = { Image: media.Image };
			images.set(hashMedia(image).hash, image);
		}
	}
	return images;
}

/** That failing, as it does offline, takes nothing away from what is on this device. */
async function attempt(copy: () => Promise<void>): Promise<void> {
	try {
		await copy();
	} catch (error) {
		console.error('Failed to back up', error);
	}
}

/** How a version fared on its way to the backup: `done` only once it is there */
export type BackupOutcome = 'done' | 'failed' | 'signedOut';

/**
 * Copies something already saved on this device to the backup, if there is one. Nobody has to
 * wait for it, as the network can take long, and the next sync makes up for one that fails.
 */
function backUp(
	{ remote }: Database,
	send: (remote: RemoteSync) => Promise<void>
): Promise<BackupOutcome> | undefined {
	return (
		remote &&
		send(remote).then(
			() => 'done',
			(error: unknown) => {
				console.error('Failed to back up', error);
				return error instanceof BackupSignedOut ? 'signedOut' : 'failed';
			}
		)
	);
}

/** The same for a report, of which one thing is sent at a time. */
function backUpReport(
	uniqueId: string,
	database: Database,
	send: (remote: RemoteSync) => Promise<void>
): void {
	void backUp(database, (remote) => sending(uniqueId, () => send(remote)));
}

function coalesceMediaReference(
	media: LooseMediaReference | undefined
): MediaReference | undefined {
	if (media === undefined) return undefined;
	if (typeof media === 'string') {
		return {
			Image: {
				HashReference: {
					hash: media,
					alt: ''
				}
			}
		};
	}
	if ('Base64' in media.Image) {
		const { hash, alt } = hashMedia({ Image: media.Image });
		return {
			Image: {
				HashReference: {
					hash,
					alt
				}
			}
		};
	}
	return { Image: media.Image };
}

export function strictifyMediaReference(
	config: LooseMediaReferencedFuizConfig
): MediaReferencedFuizConfig {
	return mapIdlessSlidesMediaSync(config, coalesceMediaReference);
}

async function collectMedia(
	media: MediaReference | undefined,
	database: LocalDatabase
): Promise<Base64Media | undefined> {
	if (media === undefined) return undefined;
	if ('HashReference' in media.Image) {
		return await retrieveMediaFromLocal(
			media.Image.HashReference.hash,
			database,
			media.Image.HashReference.alt
		);
	}
	return {
		Image: media.Image
	};
}

async function collectFuiz(fuiz: InternalFuiz, database: LocalDatabase): Promise<ExportedFuiz> {
	const collectMediaClosure = async (media: MediaReference | undefined) =>
		await collectMedia(media, database);
	return {
		...fuiz,
		config: await mapIdlessSlidesMedia(fuiz.config, collectMediaClosure)
	};
}

/** Just what is on this device, without asking the network whether there is a backup. */
export async function loadLocalOnly(): Promise<Database> {
	return { local: await loadLocalDatabase(), availableProviders: [] };
}

export async function loadDatabase(): Promise<Database> {
	const local = await loadLocalDatabase();

	let remote: RemoteSync | undefined = undefined;
	let availableProviders: Array<{ provider: RemoteSyncProvider; authenticated: boolean }> = [];

	try {
		availableProviders = await retrieveRemoteSync();
		const authenticatedProvider = availableProviders.find((p) => p.authenticated);
		if (authenticatedProvider) {
			remote = new authenticatedProvider.provider();
		}
	} catch {
		// No remote sync if auth check fails
	}

	return {
		local,
		availableProviders,
		remote
	};
}

/** Longer than any sync should take, for when a tab that is asleep holds everyone else up. */
const SYNC_WAIT_MS = 5 * 60_000;

/**
 * Syncs once no other tab, nor an earlier visit to this page, still is. Two at once would each
 * bring down the same quizzes, and leave every one of them here twice.
 */
async function alone(what: 'quizzes' | 'reports', sync: () => Promise<void>): Promise<void> {
	if (!('locks' in navigator)) return await sync();
	await navigator.locks.request(
		`fuiz-sync-${what}`,
		{ signal: AbortSignal.timeout(SYNC_WAIT_MS) },
		sync
	);
}

export async function syncRemote(database: Database): Promise<void> {
	const { remote, local } = database;
	if (!remote) return;
	await alone('quizzes', () => remote.sync(local, () => getAllCreationsLocal(local)));
}

/** The picture a quiz is shown by. Only that one is read, as a quiz can hold a lot of them. */
async function firstMedia(fuiz: InternalFuiz, database: LocalDatabase): Promise<Media | undefined> {
	for (const slide of fuiz.config.slides) {
		try {
			const media = await collectMedia(getMedia(slide), database);
			if (media) return media;
		} catch (error) {
			// One picture the browser can't read back mustn't keep all the quizzes from showing
			console.error('Unreadable picture', error);
		}
	}
	return undefined;
}

/**
 * The quizzes on this device, to list. The pictures of those that are still as in `known` are
 * taken from there, as reading them all again takes long when there are many. For the same
 * reason, a list to show right away can have the pictures of only the `newest` ones.
 */
export async function getLocalCreations(
	database: Database,
	known: Creation[] = [],
	newest = Infinity
): Promise<Creation[]> {
	const internals = await getAllCreationsLocal(database.local);
	const before = new Map(known.map((creation) => [creation.id, creation]));
	const pictured = new Set(
		toSorted(internals, ([, a], [, b]) => b.lastEdited - a.lastEdited)
			.slice(0, newest)
			.map(([id]) => id)
	);

	return await Promise.all(
		internals.map(async ([id, f]) => {
			const same = before.get(id);
			const media =
				same?.uniqueId === f.uniqueId && same.lastEdited === f.lastEdited ? same.media : undefined;
			return {
				id,
				uniqueId: f.uniqueId,
				lastEdited: f.lastEdited,
				title: f.config.title,
				slidesCount: f.config.slides.length,
				media: media ?? (pictured.has(id) ? await firstMedia(f, database.local) : undefined)
			};
		})
	);
}

export async function getAllCreations(database: Database): Promise<Creation[]> {
	await attempt(() => syncRemote(database));
	return await getLocalCreations(database);
}

export async function getCreation(
	id: CreationId,
	database: Database
): Promise<ExportedFuiz | undefined> {
	const internal = await getCreationLocal(id, database.local);
	if (!internal) return undefined;
	const fuiz = await collectFuiz(internal, database.local);
	return { ...fuiz, config: canonicalize(fuiz.config) };
}

export async function deleteCreation(id: CreationId, database: Database): Promise<void> {
	const deleted = await getBackedUpLocal(id, database.local);
	await deleteCreationLocal(id, database.local);
	if (!deleted) return;
	rememberDeleted(deleted);
	backUp(database, (remote) => deleteThere(deleted.creation.uniqueId, remote));
}

export async function addCreation(newSlide: ExportedFuiz, database: Database): Promise<CreationId> {
	const { internal, images } = internalizeFuiz(newSlide);
	const id = await addCreationLocal(internal, database.local, images);
	backUp(database, (remote) =>
		settleHere(id, newSlide.uniqueId, remote, database.local, { there: 'none', atHand: images })
	);
	return id;
}

export async function updateCreation(
	id: CreationId,
	newSlide: ExportedFuiz,
	database: Database
): Promise<void> {
	const { internal, images } = internalizeFuiz(newSlide);
	await updateCreationLocal(id, internal, database.local, images);
	backUp(database, (remote) =>
		settleHere(id, newSlide.uniqueId, remote, database.local, { editing: true, atHand: images })
	);
}

/**
 * Saves a quiz over the version it was made from, called `replaces`. Says when that is no longer
 * the one stored, as another tab saved the quiz too, and then leaves it alone. A version given as
 * `aside` stays as a quiz of its own, whose name comes back. So does how the backup of it goes.
 */
export async function replaceCreation(
	id: CreationId,
	newSlide: ExportedFuiz,
	database: Database,
	replaces: Mark,
	aside?: ExportedFuiz
): Promise<{ done: boolean; kept?: string; backup?: Promise<BackupOutcome> | undefined }> {
	const { internal, images } = internalizeFuiz(newSlide);
	const copy = aside && (await asCopy(internalizeFuiz(aside).internal, database.local));
	if (!(await replaceCreationLocal(id, internal, database.local, images, replaces, copy))) {
		return { done: false };
	}
	const backup = backUp(database, (remote) =>
		settleHere(id, newSlide.uniqueId, remote, database.local, { editing: true, atHand: images })
	);
	// It goes to the backup with the next sync
	if (copy) rememberKept({ id, title: copy.config.title });
	return { done: true, kept: copy?.config.title, backup };
}

/**
 * Gets what was changed on another device since a quiz was last here, for an editor that was
 * opened without a sync before it. The editor hears of it like of any other change. What was
 * changed only here is sent there.
 */
export function catchUpWithBackup(
	{ uniqueId }: ExportedFuiz,
	id: CreationId,
	database: Database
): Promise<BackupOutcome> | undefined {
	return backUp(database, (remote) =>
		settleHere(id, uniqueId, remote, database.local, { there: 'unknown' })
	);
}

/** Resolves a report's `fuizUniqueId` back to the local creation, when it still exists. */
export async function findCreationByUniqueId(
	uniqueId: string,
	database: Database
): Promise<{ id: CreationId; versionId: number } | undefined> {
	const found = (await getAllCreationsLocal(database.local)).find(
		([, creation]) => creation.uniqueId === uniqueId
	);
	if (!found) return undefined;
	return { id: found[0], versionId: found[1].versionId };
}

export async function syncRemoteReports(database: Database): Promise<void> {
	const { remote, local } = database;
	if (!remote) return;
	await alone('reports', () => remote.syncReports(local, () => getAllReportsLocal(local)));
}

export async function getLocalReports(database: Database): Promise<[ReportId, InternalReport][]> {
	return toSorted(
		await getAllReportsLocal(database.local),
		([, a], [, b]) => b.playedAt - a.playedAt
	);
}

export async function getAllReports(database: Database): Promise<[ReportId, InternalReport][]> {
	await attempt(() => syncRemoteReports(database));
	return await getLocalReports(database);
}

export async function getReport(
	id: ReportId,
	database: Database
): Promise<InternalReport | undefined> {
	return await getReportLocal(id, database.local);
}

/**
 * Svelte 5 wraps reactive values in a Proxy, and IndexedDB's structured clone throws
 * `DataCloneError` on one. Creations only avoid this by accident, because `internalizeFuiz`
 * rebuilds the config into fresh objects on the way in, but a report is stored exactly as
 * handed over, so it needs an explicit plain copy. A report is pure JSON data (strings,
 * numbers, arrays), so a round-trip is lossless apart from dropping `undefined` optionals,
 * which is what we want stored anyway.
 */
function plainCopy<T>(value: T): T {
	return JSON.parse(JSON.stringify(value)) as T;
}

export async function addReport(body: ReportBody, database: Database): Promise<ReportId> {
	const report: InternalReport = plainCopy({
		...body,
		uniqueId: generateUuid(),
		versionId: 0,
		lastEdited: Date.now()
	});
	const id = await addReportLocal(report, database.local);
	backUpReport(report.uniqueId, database, (remote) => remote.createReport(report.uniqueId, report));
	return id;
}

/**
 * Returns the stored report so callers editing repeatedly keep a fresh `versionId` to build
 * on: reconcile() uses it as the sole conflict tiebreaker, so re-sending the same base
 * version would leave every edit after the first invisible to sync.
 */
export async function updateReport(
	id: ReportId,
	report: InternalReport,
	database: Database
): Promise<InternalReport> {
	if (deletedHere.has(report.uniqueId)) throw new Error('the report was deleted');
	const updated: InternalReport = plainCopy({
		...report,
		versionId: report.versionId + 1,
		lastEdited: Date.now()
	});
	await updateReportLocal(id, updated, database.local);
	backUpReport(updated.uniqueId, database, (remote) =>
		remote.updateReport(updated.uniqueId, updated)
	);
	return updated;
}

export async function deleteReport(id: ReportId, database: Database): Promise<void> {
	const uniqueId = (await getReportLocal(id, database.local))?.uniqueId;
	if (!uniqueId) return;
	// Before it is gone, so that a new name still being saved doesn't bring it back
	deletedHere.add(uniqueId);
	try {
		await deleteReportLocal(id, database.local);
	} catch (error) {
		deletedHere.delete(uniqueId);
		throw error;
	}
	backUpReport(uniqueId, database, (remote) => remote.deleteReport(uniqueId));
}
