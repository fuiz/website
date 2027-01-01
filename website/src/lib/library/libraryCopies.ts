import { remembered } from '$lib/remembered';
import { addCreation, type Database, generateUuid, getCreation, loadDatabase } from '$lib/storage';
import type { IdlessFullFuizConfig } from '$lib/types';

/** The copy made of `source` before, if it is still on this device just as it was copied */
async function untouchedCopy(key: string, db: Database): Promise<number | undefined> {
	const [id, uniqueId] = remembered.get(key)?.split(' ') ?? [];
	if (!uniqueId) return undefined;
	const copy = await getCreation(Number(id), db);
	return copy?.uniqueId === uniqueId && copy.versionId === 0 ? Number(id) : undefined;
}

/**
 * Saves a quiz from the library or a share link on this device and returns its id. Opening
 * the same one again finds the copy already made, unless it has been changed since, rather
 * than filling the collection with the same quiz over and over.
 */
export async function copyOnce(
	/** What it is a copy of, such as `library_<id>` */
	source: string,
	config: () => Promise<IdlessFullFuizConfig>
): Promise<number> {
	const db = await loadDatabase();
	const key = `copy_${source}`;
	const known = await untouchedCopy(key, db);
	if (known !== undefined) return known;

	const uniqueId = generateUuid();
	const id = await addCreation(
		{ lastEdited: Date.now(), uniqueId, versionId: 0, config: await config() },
		db
	);
	remembered.set(key, `${id} ${uniqueId}`);
	return id;
}
