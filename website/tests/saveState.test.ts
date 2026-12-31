import { expect, spyOn, test } from 'bun:test';
import {
	type BackupOutcome,
	catchUpWithBackup,
	type Database,
	type ExportedFuiz,
	markOf,
	replaceCreation
} from '../src/lib/storage';
import { GoogleDriveSync } from '../src/lib/storage/providers/googleDrive';
import { saveState } from '../src/routes/[[locale]]/create/saveState';
import { FakeGoogle } from './fakeGoogle';
import { memoryDatabase } from './memoryIndexedDB';

const settled = {
	unsaved: false,
	storing: false,
	sending: false,
	hasBackup: true,
	outcome: undefined as BackupOutcome | undefined
};

test('says nothing until it is certain', () => {
	expect(saveState({ ...settled, hasBackup: undefined })).toBeUndefined();
	expect(saveState(settled)).toBeUndefined();
});

test('says it is in the backup only once it is there', () => {
	expect(saveState({ ...settled, outcome: 'done' })).toBe('backedUp');
	expect(saveState({ ...settled, outcome: 'done', sending: true })).toBe('saving');
	expect(saveState({ ...settled, outcome: 'done', storing: true })).toBe('saving');
	expect(saveState({ ...settled, outcome: 'failed' })).toBe('notBackedUp');
	expect(saveState({ ...settled, outcome: 'signedOut' })).toBe('signedOut');
	expect(saveState({ ...settled, outcome: 'done', unsaved: true })).toBe('unsaved');
	expect(saveState({ ...settled, hasBackup: false })).toBe('here');
});

/** A quiz in a browser, saved once with `answer` for what the site's API says about it. */
async function saveWith(answer?: number) {
	const google = new FakeGoogle();
	google.install();
	spyOn(console, 'error').mockImplementation(() => {});
	const db: Database = {
		local: memoryDatabase().database,
		remote: new GoogleDriveSync(),
		availableProviders: []
	};
	const { addCreation } = await import('../src/lib/storage');
	const config: ExportedFuiz['config'] = { title: 'One', slides: [] };
	const first = { uniqueId: crypto.randomUUID(), versionId: 0, lastEdited: 1000, config };
	const id = await addCreation(first, db);
	await Bun.sleep(50);
	const respond = async () => (answer ? new Response(null, { status: answer }) : undefined);
	google.before = respond;
	const next = { ...first, versionId: 1, lastEdited: 2000, config: { ...config, title: 'Two' } };
	const { done, backup } = await replaceCreation(id, next, db, markOf(first));
	return { google, db, id, next, done, outcome: await backup };
}

test('a save tells once the backup has it', async () => {
	const { google, done, outcome } = await saveWith();
	expect([done, outcome]).toEqual([true, 'done']);
	expect(google.titles()).toEqual(['Two']);
});

test('a save tells when the backup does not get it, and why', async () => {
	expect((await saveWith(500)).outcome).toBe('failed');
	expect((await saveWith(401)).outcome).toBe('signedOut');
});

test('looking again sends what did not get there', async () => {
	const { google, db, id, next } = await saveWith(500);
	expect(google.titles()).toEqual(['One']);
	google.before = async () => undefined;
	expect(await catchUpWithBackup(next, id, db)).toBe('done');
	expect(google.titles()).toEqual(['Two']);
});
