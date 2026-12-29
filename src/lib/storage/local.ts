import type { Base64Media } from '$lib/types';
import { isNotUndefined } from '$lib/util';
import {
	type CreationId,
	generateUuid,
	type InternalFuiz,
	type InternalReport,
	inlineImages,
	type LocalDatabase,
	type LooseInternalFuiz,
	type ReportId,
	strictifyMediaReference
} from '.';
import { type BackupState, type Mark, markOf } from './versions';

type StoreName = 'creations' | 'images' | 'reports';

/** `kept` is what the other version of it is called, when both were kept. */
export type EditorMessage = 'save' | { version: number; kept?: string };

/** What a request finds, or rejects when it fails. */
function result<T>(request: IDBRequest<T>): Promise<T> {
	return new Promise((resolve, reject) => {
		request.addEventListener('success', () => resolve(request.result));
		request.addEventListener('error', () => reject(request.error));
	});
}

/**
 * Settles once everything in a transaction is stored. A request that succeeded is not
 * there yet: a full disk shows up only as the transaction ends, and undoes all of it.
 */
function finished(transaction: IDBTransaction): Promise<void> {
	return new Promise((resolve, reject) => {
		transaction.addEventListener('complete', () => resolve());
		transaction.addEventListener('abort', () =>
			reject(transaction.error ?? new Error('nothing was stored'))
		);
	});
}

/** Reads every entry of a store, in the order they were added. */
async function entries<T>(name: StoreName, database: LocalDatabase): Promise<[number, T][]> {
	const store = database.transaction([name], 'readonly').objectStore(name);
	const [keys, values] = await Promise.all([result(store.getAllKeys()), result(store.getAll())]);
	return keys.map((key, i) => [parseInt(key.toString(), 10), values[i] as T]);
}

/** Stores a value, over the one at `key` when given, and returns the key it is at. */
async function store(
	name: StoreName,
	value: unknown,
	database: LocalDatabase,
	key?: number
): Promise<number> {
	const transaction = database.transaction([name], 'readwrite');
	const request = transaction.objectStore(name).put(value, key);
	// Done at once, so that it goes through even as the page closes
	transaction.commit();
	await finished(transaction);
	return parseInt(request.result.toString(), 10);
}

/**
 * Stores a newer version of what is at `key`, unless that has been deleted or is as new itself by
 * now. Looked up and stored as one, so that nothing another tab saves in between is lost.
 */
async function replaceOlder(
	name: StoreName,
	value: { versionId: number },
	database: LocalDatabase,
	key: number
): Promise<boolean> {
	const transaction = database.transaction([name], 'readwrite');
	const store = transaction.objectStore(name);
	const request: IDBRequest<{ versionId?: number } | undefined> = store.get(key);
	let replaced = false;
	request.addEventListener('success', () => {
		if (!request.result || (request.result.versionId ?? 0) >= value.versionId) return;
		store.put(value, key);
		replaced = true;
	});
	await finished(transaction);
	return replaced;
}

async function remove(name: StoreName, key: number, database: LocalDatabase): Promise<void> {
	const transaction = database.transaction([name], 'readwrite');
	transaction.objectStore(name).delete(key);
	await finished(transaction);
}

/** The oldest quizzes have no version. */
const strictifyVersion = ({ versionId = 0, lastEdited }: LooseInternalFuiz) => ({
	versionId,
	lastEdited
});

function strictifyInternalFuiz(internal: LooseInternalFuiz): InternalFuiz {
	return {
		...internal,
		config: strictifyMediaReference(internal.config),
		uniqueId: internal.uniqueId ?? generateUuid(),
		versionId: internal.versionId ?? 0
	};
}

export async function loadLocalDatabase(): Promise<LocalDatabase> {
	const request = indexedDB.open('FuizDB', 3);

	request.addEventListener('upgradeneeded', () => {
		const db = request.result;

		if (!db.objectStoreNames.contains('creations')) {
			db.createObjectStore('creations', { autoIncrement: true });
		}
		if (!db.objectStoreNames.contains('images')) {
			db.createObjectStore('images');
		}
		if (!db.objectStoreNames.contains('reports')) {
			db.createObjectStore('reports', { autoIncrement: true });
		}
	});

	return await result(request);
}

/**
 * Images known to be stored already, so that saving a quiz over and over, as the editor
 * does, needn't look each of them up again. Images are never deleted.
 */
const storedImages = new WeakMap<LocalDatabase, Set<string>>();

function knownImages(database: LocalDatabase): Set<string> {
	const known = storedImages.get(database) ?? new Set();
	storedImages.set(database, known);
	return known;
}

/** Whether an image is known to be stored; one that isn't may still be. */
function isImageKnown(hash: string, database: LocalDatabase): boolean {
	return knownImages(database).has(hash);
}

export async function retrieveMediaFromLocal(
	hash: string,
	database: LocalDatabase,
	alt?: string
): Promise<Base64Media | undefined> {
	const images = database.transaction(['images'], 'readonly').objectStore('images');
	const value: Base64Media | string | undefined = await result(images.get(hash));
	if (!value) return undefined;
	knownImages(database).add(hash);
	// The hash goes along, as working it out again takes long for a photo, at every save
	const image = typeof value === 'string' ? { data: value, alt: '' } : value.Image.Base64;
	// The picture is stored once, with the description it had then. Each question has its own.
	return { Image: { Base64: { ...image, alt: alt ?? image.alt, hash } } };
}

/** Adds the images that aren't stored yet, as part of `transaction`. */
function addImages(
	images: Map<string, Base64Media>,
	transaction: IDBTransaction,
	database: LocalDatabase
): void {
	for (const [hash, media] of images) {
		if (isImageKnown(hash, database)) continue;
		const imagesStore = transaction.objectStore('images');
		const count = imagesStore.count(hash);
		count.addEventListener('success', () => {
			if (count.result === 0) imagesStore.put(media, hash);
		});
	}
}

export async function updateLocalImagesDatabase(
	media: Base64Media,
	hash: string,
	database: LocalDatabase
): Promise<void> {
	const transaction = database.transaction(['images'], 'readwrite');
	addImages(new Map([[hash, media]]), transaction, database);
	await finished(transaction);
	knownImages(database).add(hash);
}

/**
 * Stores a quiz and its images as one: all of it or none. Everything is handed to the
 * browser before this first waits, so a save begun as the page closes still goes through,
 * and anything read afterwards, from any page, sees it.
 */
async function storeCreation(
	creation: InternalFuiz,
	images: Map<string, Base64Media>,
	database: LocalDatabase,
	id?: CreationId
): Promise<CreationId> {
	const unknown = new Map([...images].filter(([hash]) => !isImageKnown(hash, database)));
	const transaction = database.transaction(
		unknown.size > 0 ? ['creations', 'images'] : ['creations'],
		'readwrite'
	);
	const request = transaction.objectStore('creations').put(creation, id);
	if (unknown.size > 0) addImages(unknown, transaction, database);
	else transaction.commit();
	await finished(transaction);
	for (const hash of unknown.keys()) knownImages(database).add(hash);
	return parseInt(request.result.toString(), 10);
}

/**
 * Stores a quiz and its images in place of the version called `replaces`, with a `copy` to keep
 * beside it. Stores nothing, and says so, when another version is there by now. One that was
 * deleted meanwhile comes back, as somebody is still working on it.
 */
export async function replaceCreationLocal(
	id: CreationId,
	creation: InternalFuiz,
	database: LocalDatabase,
	images: Map<string, Base64Media>,
	replaces: Mark,
	copy?: InternalFuiz
): Promise<boolean> {
	// On the disk for sure, as the power can go while somebody is writing
	const transaction = database.transaction(['creations', 'images'], 'readwrite', {
		durability: 'strict'
	});
	const creations = transaction.objectStore('creations');
	const request: IDBRequest<LooseInternalFuiz | undefined> = creations.get(id);
	let done = false;
	request.addEventListener('success', () => {
		if (request.result && markOf(strictifyVersion(request.result)) !== replaces) return;
		creations.put(creation, id);
		addImages(images, transaction, database);
		if (copy) ifAbsent(copy.uniqueId, transaction, database, () => creations.put(copy));
		done = true;
	});
	await finished(transaction);
	if (done) for (const hash of images.keys()) knownImages(database).add(hash);
	return done;
}

/**
 * Gives a quiz from an older version the id it lacks, which has to stay the same from then on.
 * Read and written as one, so that nothing another tab saves in between is undone. The oldest
 * quizzes hold their pictures themselves, which are moved to where the others are.
 */
async function identify(
	id: CreationId,
	database: LocalDatabase
): Promise<InternalFuiz | undefined> {
	const transaction = database.transaction(['creations', 'images'], 'readwrite');
	const creations = transaction.objectStore('creations');
	const request: IDBRequest<LooseInternalFuiz | undefined> = creations.get(id);
	let identified: InternalFuiz | undefined;
	request.addEventListener('success', () => {
		if (!request.result) return;
		identified = strictifyInternalFuiz(request.result);
		addImages(inlineImages(request.result.config), transaction, database);
		creations.put(identified, id);
	});
	await finished(transaction);
	return identified;
}

export async function getAllCreationsLocal(
	database: LocalDatabase
): Promise<[CreationId, InternalFuiz][]> {
	const creations = await entries<LooseInternalFuiz>('creations', database);
	const read = await Promise.all(
		creations.map(async ([id, creation]): Promise<[CreationId, InternalFuiz] | undefined> => {
			let strict: InternalFuiz | undefined;
			try {
				strict = strictifyInternalFuiz(creation);
			} catch (error) {
				// Left as it is, and out of the list: one that is broken mustn't hide the others
				console.error('Unreadable quiz', id, error);
				return undefined;
			}
			if (creation.uniqueId === undefined) {
				// With no room left to store its id, it can still be listed
				strict = await identify(id, database).catch(() => strict);
			}
			return strict && [id, strict];
		})
	);
	return read.filter(isNotUndefined);
}

export async function getCreationLocal(
	id: CreationId,
	database: LocalDatabase
): Promise<InternalFuiz | undefined> {
	const creations = database.transaction(['creations'], 'readonly').objectStore('creations');
	const found: LooseInternalFuiz | undefined = await result(creations.get(id));
	if (!found) return undefined;
	const strict = strictifyInternalFuiz(found);
	// With no room left to store its id, it can still be opened
	return found.uniqueId === undefined ? await identify(id, database).catch(() => strict) : strict;
}

/**
 * Where what is remembered about a quiz's backup is kept: with the images, which are only ever
 * asked for by name. A store of its own would take a newer version of the database, and that
 * can't be opened while another tab still has the older one open.
 */
const stateKey = (id: CreationId) => `backup/${id}`;

/** A quiz and what is known about its backup, as they were at one and the same moment. */
export async function getBackedUpLocal(
	id: CreationId,
	database: LocalDatabase
): Promise<{ creation: InternalFuiz; state?: BackupState } | undefined> {
	const transaction = database.transaction(['creations', 'images'], 'readonly');
	const [found, state] = await Promise.all([
		result<LooseInternalFuiz | undefined>(transaction.objectStore('creations').get(id)),
		result<BackupState | undefined>(transaction.objectStore('images').get(stateKey(id)))
	]);
	// One whose id couldn't be stored gets another each time, and would be sent every time
	if (found?.uniqueId === undefined) return undefined;
	return { creation: strictifyInternalFuiz(found), state };
}

/** Remembers something about a quiz's backup, unless the quiz has been deleted. */
export async function setBackupStateLocal(
	id: CreationId,
	state: BackupState,
	database: LocalDatabase
): Promise<void> {
	const transaction = database.transaction(['creations', 'images'], 'readwrite');
	const count = transaction.objectStore('creations').count(id);
	count.addEventListener('success', () => {
		if (count.result > 0) transaction.objectStore('images').put(state, stateKey(id));
	});
	await finished(transaction);
}

/** The `uniqueId` of each quiz by where it is, which never changes, so each is read once. */
const knownIds = new WeakMap<LocalDatabase, Map<IDBValidKey, string | undefined>>();

/** Calls `then` within the transaction if no quiz here goes by `uniqueId`. */
function ifAbsent(
	uniqueId: string,
	transaction: IDBTransaction,
	database: LocalDatabase,
	then: () => void
): void {
	const known = knownIds.get(database) ?? new Map();
	knownIds.set(database, known);
	const creations = transaction.objectStore('creations');
	const keys = creations.getAllKeys();
	keys.addEventListener('success', () => {
		const unread = keys.result.filter((key) => !known.has(key));
		const decide = () => {
			if (!keys.result.some((key) => known.get(key) === uniqueId)) then();
		};
		let left = unread.length;
		if (left === 0) decide();
		for (const key of unread) {
			const request: IDBRequest<LooseInternalFuiz | undefined> = creations.get(key);
			request.addEventListener('success', () => {
				if (request.result?.uniqueId !== undefined) known.set(key, request.result.uniqueId);
				if (--left === 0) decide();
			});
		}
	});
}

/** Adds a quiz from the backup, unless it is here already, as another tab may have been first. */
export async function addBackedUpLocal(
	creation: InternalFuiz,
	state: BackupState,
	database: LocalDatabase
): Promise<void> {
	const transaction = database.transaction(['creations', 'images'], 'readwrite');
	ifAbsent(creation.uniqueId, transaction, database, () => {
		const added = transaction.objectStore('creations').put(creation);
		added.addEventListener('success', () => {
			transaction.objectStore('images').put(state, stateKey(Number(added.result)));
		});
	});
	await finished(transaction);
}

/**
 * Puts another version in a quiz's place, together with what is known about its backup and with
 * a `copy` to keep beside it: all of it or none. Does nothing when the quiz is no longer the
 * version called `mark`, so that nothing saved in the meantime is lost.
 */
export async function settleLocal(
	id: CreationId,
	mark: Mark,
	{
		creation,
		state,
		copy,
		copyOver
	}: {
		creation: InternalFuiz;
		state?: BackupState;
		copy?: InternalFuiz;
		/** An earlier copy that the new one takes the place of, if it is still the same */
		copyOver?: { id: CreationId; mark: Mark };
	},
	database: LocalDatabase
): Promise<{ done: boolean; copyId?: CreationId }> {
	const transaction = database.transaction(['creations', 'images'], 'readwrite');
	const creations = transaction.objectStore('creations');
	const request: IDBRequest<LooseInternalFuiz | undefined> = creations.get(id);
	let done = false;
	let added: IDBRequest<IDBValidKey> | undefined;
	request.addEventListener('success', () => {
		if (!request.result || markOf(strictifyVersion(request.result)) !== mark) return;
		creations.put(creation, id);
		if (state) transaction.objectStore('images').put(state, stateKey(id));
		done = true;
		if (!copy) return;
		if (!copyOver) {
			ifAbsent(copy.uniqueId, transaction, database, () => {
				added = creations.put(copy);
			});
			return;
		}
		const earlier: IDBRequest<LooseInternalFuiz | undefined> = creations.get(copyOver.id);
		earlier.addEventListener('success', () => {
			const { result } = earlier;
			if (result && markOf(strictifyVersion(result)) === copyOver.mark) {
				added = creations.put(copy, copyOver.id);
			} else {
				added = creations.put({ ...copy, uniqueId: generateUuid() });
			}
		});
	});
	await finished(transaction);
	return { done, copyId: added && Number(added.result) };
}

export async function deleteCreationLocal(id: CreationId, database: LocalDatabase): Promise<void> {
	const transaction = database.transaction(['creations', 'images'], 'readwrite');
	transaction.objectStore('creations').delete(id);
	transaction.objectStore('images').delete(stateKey(id));
	await finished(transaction);
}

export async function addCreationLocal(
	internalFuiz: InternalFuiz,
	database: LocalDatabase,
	images: Map<string, Base64Media> = new Map()
): Promise<CreationId> {
	return await storeCreation(internalFuiz, images, database);
}

export async function updateCreationLocal(
	id: CreationId,
	internalFuiz: InternalFuiz,
	database: LocalDatabase,
	images: Map<string, Base64Media> = new Map()
): Promise<void> {
	await storeCreation(internalFuiz, images, database, id);
}

/**
 * Tells the editors that have a quiz open about it: that another version took its place, or to
 * save what is being typed. The name is the one they listen to.
 */
export function tellEditors(id: CreationId, message: EditorMessage): void {
	const editors = new BroadcastChannel(`fuiz-quiz-${id}`);
	editors.postMessage(message);
	editors.close();
}

export async function getAllReportsLocal(
	database: LocalDatabase
): Promise<[ReportId, InternalReport][]> {
	return await entries<InternalReport>('reports', database);
}

export async function getReportLocal(
	id: ReportId,
	database: LocalDatabase
): Promise<InternalReport | undefined> {
	const reports = database.transaction(['reports'], 'readonly').objectStore('reports');
	return await result(reports.get(id));
}

export async function addReportLocal(
	report: InternalReport,
	database: LocalDatabase
): Promise<ReportId> {
	return await store('reports', report, database);
}

export async function updateReportLocal(
	id: ReportId,
	report: InternalReport,
	database: LocalDatabase
): Promise<void> {
	await store('reports', report, database, id);
}

export async function replaceOlderReportLocal(
	id: ReportId,
	report: InternalReport,
	database: LocalDatabase
): Promise<void> {
	await replaceOlder('reports', report, database, id);
}

export async function deleteReportLocal(id: ReportId, database: LocalDatabase): Promise<void> {
	await remove('reports', id, database);
}
