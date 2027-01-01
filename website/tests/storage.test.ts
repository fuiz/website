import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import {
	addCreation,
	type Database,
	deleteCreation,
	type ExportedFuiz,
	getCreation,
	getLocalCreations,
	syncRemote,
	updateCreation
} from '../src/lib/storage';
import { CloudBackup } from '../src/lib/storage/cloudBackup';
import { deletedQuizzes } from '../src/lib/storage/quizSync';
import { deletedHere } from '../src/lib/storage/utils';
import { FakeBackup } from './fakeBackup';
import { memoryDatabase } from './memoryIndexedDB';

let drive: FakeBackup;
let db: Database;
let memory: ReturnType<typeof memoryDatabase>;

beforeEach(() => {
	drive = new FakeBackup();
	drive.install();
	spyOn(console, 'error').mockImplementation(() => {});
	memory = memoryDatabase();
	db = {
		local: memory.database,
		remote: new CloudBackup('Google Drive', '/api/gdrive'),
		backups: []
	};
});

afterEach(() => {
	deletedHere.clear();
	deletedQuizzes.clear();
	spyOn(globalThis, 'fetch').mockRestore();
	spyOn(console, 'error').mockRestore();
});

/** Long enough for everything on its way to arrive. */
const settle = () => Bun.sleep(100);

const picture = (data: string) => ({ Image: { Base64: { data, alt: '' } } });

const quiz = (uniqueId: string, title: string, versionId = 0, data?: string): ExportedFuiz => ({
	uniqueId,
	versionId,
	lastEdited: versionId,
	config: {
		title,
		slides: [
			{
				InfoSlide: {
					title: 'Hello',
					body: '',
					introduce_question: 0,
					points_awarded: 0,
					duration: null,
					media: data === undefined ? undefined : picture(data)
				}
			}
		] as unknown as ExportedFuiz['config']['slides']
	}
});

/** Puts a quiz in the backup from another device. */
const putInDrive = async ({ uniqueId, ...stored }: ExportedFuiz) => {
	await fetch(`/api/gdrive/fuiz/${uniqueId}`, { method: 'POST', body: JSON.stringify(stored) });
};

/** The quizzes in the backup */
const backedUp = () => drive.files.filter(({ kind }) => kind === 'fuiz').map(({ name }) => name);

/** The titles on this device, whatever order they are in. */
const titles = async () => (await getLocalCreations(db)).map(({ title }) => title).sort();

/** The same device's storage as another tab sees it, with nothing remembered. */
const otherTab = (): Database => ({ ...db, remote: undefined });

describe('syncing', () => {
	it('does not bring down a quiz made while the backup was answering', async () => {
		drive.before = async (method, path) => {
			if (method !== 'GET' || path !== 'fuiz') return undefined;
			await addCreation(quiz('new', 'New'), db);
			await settle();
			return undefined;
		};
		await syncRemote(db);
		expect(backedUp()).toEqual(['new']);
		expect(await titles()).toEqual(['New']);
	});

	it('does not bring back a quiz another tab deleted while the backup was answering', async () => {
		const id = await addCreation(quiz('a', 'A'), db);
		await settle();
		drive.before = async (method, path) => {
			if (method !== 'GET' || path !== 'fuiz') return undefined;
			await deleteCreation(id, otherTab());
			deletedHere.clear();
			return undefined;
		};
		await syncRemote(db);
		expect(await titles()).toEqual([]);
	});

	it('leaves nothing in the backup of a quiz another tab deletes as it is sent', async () => {
		const id = await addCreation(quiz('a', 'A'), otherTab());
		drive.before = async (method) => {
			if (method !== 'POST') return undefined;
			await deleteCreation(id, otherTab());
			deletedHere.clear();
			return undefined;
		};
		await syncRemote(db);
		expect(backedUp()).toEqual([]);
	});

	it('keeps what was saved here while a newer version was arriving, or deleted', async () => {
		const a = await addCreation(quiz('a', 'Old', 1), otherTab());
		const b = await addCreation(quiz('b', 'Old', 1), otherTab());
		await addCreation(quiz('c', 'Old', 1), otherTab());
		for (const id of ['a', 'b', 'c']) await putInDrive(quiz(id, 'Theirs', 2));
		drive.before = async (method, path) => {
			if (method === 'GET' && path === 'fuiz/a') {
				await updateCreation(a, quiz('a', 'Mine', 2), otherTab());
			}
			if (method === 'GET' && path === 'fuiz/b') await deleteCreation(b, otherTab());
			return undefined;
		};
		await syncRemote(db);
		expect(await titles()).toEqual(['Mine', 'Theirs']);
	});

	it('brings everything back when the browser has deleted it', async () => {
		await addCreation(quiz('a', 'A', 1, 'a picture'), db);
		await addCreation(quiz('b', 'B'), db);
		await settle();
		// As Safari does after a while without a visit: all at once, and nothing says so
		db = {
			...db,
			local: memoryDatabase().database,
			remote: new CloudBackup('Google Drive', '/api/gdrive')
		};
		await syncRemote(db);
		expect(await titles()).toEqual(['A', 'B']);
		expect(backedUp().sort()).toEqual(['a', 'b']);
		const [a] = (await getLocalCreations(db)).filter(({ title }) => title === 'A');
		expect((await getCreation(a.id, db))?.config.slides).toHaveLength(1);
		expect(a.media).toBeDefined();
	});

	it('tells an editor that has the quiz open about a newer version', async () => {
		const id = await addCreation(quiz('a', 'Old', 1), otherTab());
		await putInDrive(quiz('a', 'Theirs', 7));
		const editor = new BroadcastChannel(`fuiz-quiz-${id}`);
		const told = new Promise((resolve) => {
			editor.onmessage = ({ data }) => data !== 'save' && resolve(data);
		});
		await syncRemote(db);
		expect(await told).toEqual({ version: 7 });
		editor.close();
	});

	it('still backs up a second copy after the first is deleted', async () => {
		const first = await addCreation(quiz('a', 'Twice'), db);
		await addCreation(quiz('a', 'Twice'), db);
		await settle();
		await deleteCreation(first, db);
		await settle();
		await syncRemote(db);
		expect(await titles()).toEqual(['Twice']);
		expect(backedUp()).toEqual(['a']);
	});
});

describe('backing up what is saved', () => {
	it('is not waited for', async () => {
		drive.before = () => new Promise(() => {});
		const id = await addCreation(quiz('stuck', 'A'), db);
		await updateCreation(id, quiz('stuck', 'B', 1), db);
		await deleteCreation(id, db);
		expect(await titles()).toEqual([]);
	});

	it('arrives in the order it was done', async () => {
		let delay = 20;
		// Each faster than the one before, so that all of them at once would arrive backwards
		drive.before = async () => {
			delay = Math.max(0, delay - 7);
			await Bun.sleep(delay);
			return undefined;
		};
		const id = await addCreation(quiz('a', 'A'), db);
		await updateCreation(id, quiz('a', 'B', 1), db);
		await updateCreation(id, quiz('a', 'C', 2), db);
		await settle();
		expect(drive.quiz('a')).toMatchObject({ versionId: 2, config: { title: 'C' } });

		const gone = await addCreation(quiz('gone', 'Gone'), db);
		await deleteCreation(gone, db);
		await settle();
		expect(backedUp()).toEqual(['a']);
	});

	it('sends a picture again that did not arrive before', async () => {
		const id = await addCreation(quiz('a', 'A'), db);
		await settle();
		drive.before = async (_, path) =>
			path.startsWith('images/') ? new Response(null, { status: 500 }) : undefined;
		await updateCreation(id, quiz('a', 'A', 1, 'data:,photo'), db);
		await settle();
		// The quiz isn't there without its picture either
		expect(drive.quiz('a')?.versionId).toBe(0);

		drive.before = async () => undefined;
		await updateCreation(id, quiz('a', 'A', 2, 'data:,photo'), db);
		await settle();
		expect(drive.quiz('a')?.versionId).toBe(2);
		expect(drive.files.filter(({ kind }) => kind === 'images')).toHaveLength(1);
	});

	it('asks for each picture once', async () => {
		const asked: string[] = [];
		drive.before = async (method, path) => {
			if (path.startsWith('images/')) asked.push(method);
			return undefined;
		};
		const id = await addCreation(quiz('a', 'A', 0, 'data:,photo'), db);
		for (const version of [1, 2, 3]) {
			await updateCreation(id, quiz('a', 'A', version, 'data:,photo'), db);
		}
		await settle();
		expect(asked).toEqual(['HEAD', 'POST']);
	});
});

describe('quizzes from older versions', () => {
	const old = (title: string) => {
		const { config, lastEdited } = quiz('', title, 0, 'data:,old');
		return { config, lastEdited };
	};

	it('keep the pictures they hold themselves', async () => {
		memory.stores.get('creations')?.set(1, old('Old'));
		const [listed] = await getLocalCreations(db);
		expect(listed.media).toMatchObject(picture('data:,old'));
		const opened = await getCreation(1, db);
		expect(opened?.uniqueId).toBe(listed.uniqueId);
		expect(opened?.config.slides[0]).toMatchObject({
			InfoSlide: { media: picture('data:,old') }
		});
	});

	it('are listed, but not sent, when there is no room to give them an id', async () => {
		memory.stores.get('creations')?.set(100, old('Old'));
		await addCreation(quiz('a', 'A'), otherTab());
		memory.disk.full = true;
		expect(await titles()).toEqual(['A', 'Old']);
		await syncRemote(db);
		expect(backedUp()).toEqual(['a']);
	});
});

describe('getLocalCreations', () => {
	it('reads the pictures of only the newest, and the others when asked again', async () => {
		for (const version of [1, 2, 3]) {
			await addCreation(quiz(`q${version}`, `Q${version}`, version, `data:,${version}`), db);
		}
		const first = await getLocalCreations(db, [], 1);
		expect(first.map(({ media }) => media !== undefined)).toEqual([false, false, true]);
		const all = await getLocalCreations(db, first);
		expect(all.map(({ media }) => media !== undefined)).toEqual([true, true, true]);
	});
});
