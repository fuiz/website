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

type StoreName = 'creations' | 'images' | 'reports';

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

export async function deleteCreationLocal(id: CreationId, database: LocalDatabase): Promise<void> {
	await remove('creations', id, database);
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
 * Takes over a newer version from the backup, and says so to an editor that has the quiz open,
 * which would otherwise save its older one over it. The name is the one the editor listens to.
 */
export async function replaceOlderCreationLocal(
	id: CreationId,
	creation: InternalFuiz,
	database: LocalDatabase
): Promise<void> {
	if (!(await replaceOlder('creations', creation, database, id))) return;
	const editors = new BroadcastChannel(`fuiz-quiz-${id}`);
	editors.postMessage(creation.versionId);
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
