import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import * as m from '../src/lib/paraglide/messages.js';
import {
	addCreation,
	catchUpWithBackup,
	type Database,
	deleteCreation,
	type EditorMessage,
	type ExportedFuiz,
	getCreation,
	getLocalCreations,
	syncRemote,
	takeKept,
	updateCreation
} from '../src/lib/storage';
import { GoogleDriveSync } from '../src/lib/storage/providers/googleDrive';
import { deletedQuizzes } from '../src/lib/storage/quizSync';
import { deletedHere } from '../src/lib/storage/utils';
import { FakeGoogle } from './fakeGoogle';
import { memoryDatabase } from './memoryIndexedDB';

const other = (title: string) => m.other_version({ title });
const settle = () => Bun.sleep(150);

let google: FakeGoogle;
let now: number;

/** A browser with the site open: what it stores, and whether it can reach the network. */
class Device {
	memory = memoryDatabase();
	/** How far off its clock is */
	clock = 0;
	private remote = new GoogleDriveSync();
	online = false;

	get db(): Database {
		return {
			local: this.memory.database,
			remote: this.online ? this.remote : undefined,
			availableProviders: []
		};
	}

	get withBackup(): Database {
		return { ...this.db, remote: this.remote };
	}

	time() {
		return ++now * 1000 + this.clock;
	}

	async add(title: string, uniqueId = 'q') {
		const lastEdited = this.time();
		const id = await addCreation(
			{ uniqueId, versionId: 0, lastEdited, config: content(title) },
			this.db
		);
		await this.sent();
		return id;
	}

	private async sent() {
		if (this.online) await settle();
	}

	async find(title: string): Promise<[number, ExportedFuiz]> {
		for (const { id } of await getLocalCreations(this.db)) {
			const quiz = await getCreation(id, this.db);
			if (quiz?.config.title === title) return [id, quiz];
		}
		throw new Error(`no quiz called ${title}`);
	}

	/** What the editor does when something is typed. */
	async edit(from: string, title: string) {
		const [id, quiz] = await this.find(from);
		await updateCreation(
			id,
			{
				...quiz,
				versionId: quiz.versionId + 1,
				lastEdited: this.time(),
				config: content(title)
			},
			this.db
		);
		await this.sent();
	}

	/** Opens the create page: a new page, which remembers nothing of earlier ones. */
	async sync() {
		await syncRemote({ ...this.db, remote: new GoogleDriveSync() });
	}

	async titles() {
		return (await getLocalCreations(this.db)).map(({ title }) => title).sort();
	}
}

const content = (title: string, data?: string): ExportedFuiz['config'] => ({
	title,
	slides: [
		{
			InfoSlide: {
				title: 'Hello',
				body: '',
				introduce_question: 0,
				points_awarded: 0,
				duration: null,
				media: data === undefined ? undefined : { Image: { Base64: { data, alt: '' } } }
			}
		}
	] as unknown as ExportedFuiz['config']['slides']
});

let laptop: Device;
let desktop: Device;

/** Syncs both until neither has anything new for the other. */
async function syncBoth() {
	for (let i = 0; i < 2; i++) {
		await laptop.sync();
		await desktop.sync();
	}
}

/** Everywhere the same quizzes, and nothing more to send. */
async function expectEverywhere(...titles: string[]) {
	await syncBoth();
	const sorted = [...titles].sort();
	expect(await laptop.titles()).toEqual(sorted);
	expect(await desktop.titles()).toEqual(sorted);
	expect(google.titles()).toEqual(sorted);
	google.calls = [];
	await syncBoth();
	expect(google.calls.filter((call) => call !== 'GET fuiz')).toEqual([]);
}

beforeEach(() => {
	takeKept();
	now = 1_000_000;
	google = new FakeGoogle();
	google.install();
	spyOn(console, 'error').mockImplementation(() => {});
	laptop = new Device();
	desktop = new Device();
});

afterEach(() => {
	forgetDeleted();
	takeKept();
	spyOn(globalThis, 'fetch').mockRestore();
	spyOn(console, 'error').mockRestore();
});

/** As a page opened anew does. */
function forgetDeleted() {
	deletedHere.clear();
	deletedQuizzes.clear();
}

/** The same quiz on both, as synced. */
async function shared(title = 'Quiz') {
	await laptop.add(title);
	await syncBoth();
	expect(await desktop.titles()).toEqual([title]);
	google.calls = [];
}

describe('a quiz edited on two devices before they synced', () => {
	it('is kept in both versions, the newer one in its place', async () => {
		await shared();
		await laptop.edit('Quiz', 'Laptop');
		await desktop.edit('Quiz', 'Desktop');
		await laptop.sync();
		await desktop.sync();
		expect(takeKept()).toEqual([other('Laptop')]);
		await expectEverywhere('Desktop', other('Laptop'));
		const [, onLaptop] = await laptop.find('Desktop');
		expect(onLaptop.uniqueId).toBe('q');
		expect(takeKept()).toEqual([]);
	});

	it('gives the place to the newer one also when that is in the backup', async () => {
		await shared();
		await desktop.edit('Quiz', 'Desktop');
		await laptop.edit('Quiz', 'Laptop');
		await laptop.sync();
		await desktop.sync();
		expect((await desktop.find('Laptop'))[1].uniqueId).toBe('q');
		await expectEverywhere('Laptop', other('Desktop'));
	});

	it('is noticed whatever their numbers are', async () => {
		for (const [many, few] of [
			[laptop, desktop],
			[desktop, laptop]
		]) {
			google.files = [];
			laptop.memory = memoryDatabase();
			desktop.memory = memoryDatabase();
			await shared();
			await many.edit('Quiz', 'Many');
			for (let i = 0; i < 5; i++) await many.edit('Many', 'Many');
			await few.edit('Quiz', 'Few');
			await expectEverywhere('Few', other('Many'));
			// and goes on as before
			await laptop.edit('Few', 'Next');
			await expectEverywhere('Next', other('Many'));
			await desktop.edit('Next', 'Last');
			await expectEverywhere('Last', other('Many'));
		}
	});

	it('is noticed when it is saved, without a sync first', async () => {
		await shared();
		laptop.online = true;
		await laptop.edit('Quiz', 'Laptop');
		desktop.online = true;
		await desktop.edit('Quiz', 'Desktop');
		expect(google.titles()).toEqual(['Desktop', other('Laptop')].sort());
		await expectEverywhere('Desktop', other('Laptop'));
	});

	it('keeps what is being edited in place, though its clock is behind', async () => {
		await shared();
		laptop.online = true;
		await laptop.edit('Quiz', 'Laptop');
		desktop.clock = -1e10;
		desktop.online = true;
		await desktop.edit('Quiz', 'Desktop');
		await desktop.edit('Desktop', 'Desktop 2');
		await expectEverywhere('Desktop 2', other('Laptop'));
	});

	it('keeps both also with a clock that is wrong', async () => {
		await shared();
		laptop.clock = 1e10;
		await laptop.edit('Quiz', 'Laptop');
		await desktop.edit('Quiz', 'Desktop');
		await expectEverywhere('Laptop', other('Desktop'));
	});

	it('is one quiz when both say the same', async () => {
		await shared();
		await laptop.edit('Quiz', 'Same');
		await desktop.edit('Quiz', 'Same');
		await expectEverywhere('Same');
		expect(takeKept()).toEqual([]);
		await laptop.edit('Same', 'Next');
		await expectEverywhere('Next');
	});

	it('can happen again, also to the copy', async () => {
		await shared();
		for (const name of ['One', 'Two']) {
			const [id] = (await laptop.titles()).filter((title) => !title.includes('('));
			await laptop.edit(id, `Laptop ${name}`);
			await desktop.edit(id, `Desktop ${name}`);
			await syncBoth();
		}
		const all = ['Desktop Two', other('Laptop Two'), other('Laptop One')];
		await expectEverywhere(...all);
		await laptop.edit(other('Laptop One'), other('Laptop One'));
		await desktop.edit(other('Laptop One'), other('Desktop One'));
		await expectEverywhere(
			'Desktop Two',
			other('Laptop Two'),
			other('Desktop One'),
			other('Laptop One')
		);
	});

	it('gives each other version a name of its own', async () => {
		await shared();
		for (let i = 0; i < 2; i++) {
			await laptop.edit('Quiz', 'Quiz');
			const [id, quiz] = await laptop.find('Quiz');
			await updateCreation(
				id,
				{ ...quiz, versionId: quiz.versionId + 1, config: content('Quiz', `data:,${i}`) },
				laptop.db
			);
			await desktop.edit('Quiz', 'Quiz');
			await syncBoth();
		}
		await expectEverywhere('Quiz', other('Quiz'), `${other('Quiz')} 2`);
	});

	it('works out between three devices', async () => {
		const phone = new Device();
		await shared();
		await phone.sync();
		await laptop.edit('Quiz', 'Laptop');
		await desktop.edit('Quiz', 'Desktop');
		await phone.edit('Quiz', 'Phone');
		await laptop.sync();
		await desktop.sync();
		await phone.sync();
		await expectEverywhere('Phone', other('Desktop'), other('Laptop'));
		await phone.sync();
		expect(await phone.titles()).toEqual(await laptop.titles());
	});

	it('keeps the pictures of both', async () => {
		await shared();
		for (const [device, name] of [
			[laptop, 'Laptop'],
			[desktop, 'Desktop']
		] as const) {
			const [id, quiz] = await device.find('Quiz');
			await updateCreation(
				id,
				{
					...quiz,
					versionId: 1,
					lastEdited: device.time(),
					config: content(name, `data:,${name}`)
				},
				device.db
			);
		}
		await expectEverywhere('Desktop', other('Laptop'));
		for (const device of [laptop, desktop]) {
			for (const [title, data] of [
				['Desktop', 'data:,Desktop'],
				[other('Laptop'), 'data:,Laptop']
			]) {
				const [, quiz] = await device.find(title);
				expect(quiz.config.slides[0]).toMatchObject({
					InfoSlide: { media: { Image: { Base64: { data } } } }
				});
			}
		}
	});
});

describe('a quiz edited on one device', () => {
	it('is taken over by the other, back and forth, with wrong clocks', async () => {
		laptop.clock = -1e10;
		desktop.clock = 1e10;
		await shared();
		let title = 'Quiz';
		for (let i = 0; i < 3; i++) {
			for (const device of [laptop, desktop]) {
				await device.edit(title, `Edit ${i}`);
				title = `Edit ${i}`;
				await device.edit(title, title);
				await syncBoth();
			}
		}
		await expectEverywhere(title);
		expect(takeKept()).toEqual([]);
	});

	it('is taken over by another tab of the same browser without a copy', async () => {
		await shared();
		const tab = new Device();
		tab.memory = laptop.memory;
		laptop.online = true;
		tab.online = true;
		await laptop.edit('Quiz', 'One');
		await tab.edit('One', 'Two');
		await laptop.edit('Two', 'Three');
		await Promise.all([laptop.sync(), tab.sync(), laptop.edit('Three', 'Four')]);
		await expectEverywhere('Four');
	});

	it('comes back when it was deleted on the other in the meantime', async () => {
		await shared();
		const [id] = await desktop.find('Quiz');
		desktop.online = true;
		await laptop.edit('Quiz', 'Edited');
		await deleteCreation(id, desktop.db);
		await settle();
		expect(google.titles()).toEqual([]);
		await laptop.sync();
		// The page it was deleted on is still open
		await desktop.sync();
		expect(await desktop.titles()).toEqual(['Edited']);
		await expectEverywhere('Edited');
	});

	it('is left in the backup when the other deletes what it last had', async () => {
		await shared();
		const [id] = await desktop.find('Quiz');
		await laptop.edit('Quiz', 'Edited');
		await laptop.sync();
		desktop.online = true;
		await deleteCreation(id, desktop.db);
		await settle();
		expect(google.titles()).toEqual(['Edited']);
		await expectEverywhere('Edited');
	});

	it('is deleted for good when it was not edited', async () => {
		await shared();
		const [id] = await laptop.find('Quiz');
		await deleteCreation(id, laptop.withBackup);
		await settle();
		expect(google.titles()).toEqual([]);
	});
});

describe('a sync cut short', () => {
	/** Every place where the connection or the page can go away, one after the other. */
	const interrupted = async (act: () => Promise<void>, titles: string[]) => {
		for (const lost of ['request', 'answer']) {
			for (let at = 1; at < 12; at++) {
				google.files = [];
				laptop.memory = memoryDatabase();
				desktop.memory = memoryDatabase();
				await shared();
				let count = 0;
				const cut = async () => {
					if (++count >= at) throw new TypeError('Failed to fetch');
				};
				await act();
				if (lost === 'request') google.before = () => cut() as Promise<undefined>;
				else google.after = cut;
				await laptop.sync().catch(() => {});
				await desktop.sync().catch(() => {});
				google.before = async () => undefined;
				google.after = async () => {};
				await expectEverywhere(...titles);
			}
		}
	};

	it('makes no second copy', async () => {
		await interrupted(async () => {
			await laptop.edit('Quiz', 'Laptop');
			await desktop.edit('Quiz', 'Desktop');
		}, ['Desktop', other('Laptop')]);
		await interrupted(async () => {
			await desktop.edit('Quiz', 'Desktop');
			await laptop.edit('Quiz', 'Laptop');
		}, ['Laptop', other('Desktop')]);
	});

	it('makes no copy when only one side changed', async () => {
		await interrupted(async () => {
			await laptop.edit('Quiz', 'Edited');
		}, ['Edited']);
	});

	it('knows a version it sent without hearing back', async () => {
		await shared();
		await laptop.edit('Quiz', 'Laptop');
		google.after = async (method) => {
			if (method === 'PUT') throw new TypeError('Failed to fetch');
		};
		await laptop.sync().catch(() => {});
		google.after = async () => {};
		// Edited on from there on both sides of the lost answer
		await laptop.edit('Laptop', 'Laptop 2');
		await laptop.sync();
		await expectEverywhere('Laptop 2');

		google.after = async (method) => {
			if (method === 'PUT') throw new TypeError('Failed to fetch');
		};
		await laptop.edit('Laptop 2', 'Laptop 3');
		await laptop.sync().catch(() => {});
		google.after = async () => {};
		await desktop.sync();
		await desktop.edit('Laptop 3', 'Desktop');
		await expectEverywhere('Desktop');
	});

	it('changes nothing with a full disk, and catches up once there is room', async () => {
		await shared();
		await desktop.edit('Quiz', 'Desktop');
		await laptop.edit('Quiz', 'Laptop');
		await laptop.sync();
		desktop.memory.disk.full = true;
		expect(desktop.sync()).rejects.toThrow('full');
		await desktop.sync().catch(() => {});
		expect(await desktop.titles()).toEqual(['Desktop']);
		expect(google.titles()).toEqual(['Laptop']);
		desktop.memory.disk.full = false;
		await expectEverywhere('Laptop', other('Desktop'));
	});
});

/** A device whose page is from before versions were kept count of. */
class OldDevice {
	stored?: { versionId: number; lastEdited: number; config: { title: string } };

	edit(title: string) {
		this.stored = {
			versionId: (this.stored?.versionId ?? 0) + 1,
			lastEdited: ++now * 1000,
			config: { ...content(title) }
		};
	}

	async sync() {
		const there = google.quiz('q');
		if (!there) return;
		const { versionId } = this.stored ?? { versionId: -1 };
		if (there.versionId > versionId) this.stored = there;
		if (there.versionId < versionId) await this.send();
	}

	async send() {
		await fetch('/api/gdrive/fuiz/q', {
			method: 'PUT',
			body: JSON.stringify({ ...this.stored, uniqueId: 'q' })
		});
	}
}

describe('next to an older version of the site', () => {
	it('makes no copy of what that edited', async () => {
		await shared();
		const old = new OldDevice();
		await old.sync();
		for (const title of ['One', 'Two']) {
			old.edit(title);
			await old.sync();
			await expectEverywhere(title);
			await laptop.edit(title, `${title} more`);
			await expectEverywhere(`${title} more`);
			await old.sync();
			expect(old.stored?.config.title).toBe(`${title} more`);
		}
	});

	it('keeps both when that put its own over a later one', async () => {
		await shared();
		const old = new OldDevice();
		await old.sync();
		await laptop.edit('Quiz', 'Laptop');
		await laptop.edit('Laptop', 'Laptop');
		await laptop.sync();
		old.edit('Old');
		await old.send();
		await expectEverywhere('Old', other('Laptop'));
	});

	it('keeps both when neither had the other', async () => {
		await shared();
		const old = new OldDevice();
		await old.sync();
		old.edit('Old');
		old.edit('Old');
		await old.sync();
		await laptop.edit('Quiz', 'Laptop');
		await laptop.sync();
		await old.sync();
		expect(old.stored?.config.title).toBe('Laptop');
		await expectEverywhere('Laptop', other('Old'));
	});
});

describe('quizzes from before this was kept count of', () => {
	/** Takes away everything that is remembered, as in a browser that last ran the older site. */
	const forget = () => {
		for (const { memory } of [laptop, desktop]) {
			const images = memory.stores.get('images');
			for (const key of images?.keys() ?? []) {
				if (String(key).startsWith('backup/')) images?.delete(key);
			}
			for (const quiz of memory.stores.get('creations')?.values() ?? []) {
				delete (quiz as { from?: string }).from;
			}
		}
		for (const file of google.files) {
			const { history: _, ...config } = JSON.parse(file.content);
			file.content = JSON.stringify(config);
		}
	};

	it('are taken over when only one side changed', async () => {
		await shared();
		await laptop.edit('Quiz', 'Edited');
		await laptop.sync();
		forget();
		await expectEverywhere('Edited');
		await desktop.edit('Edited', 'Again');
		await expectEverywhere('Again');
	});

	it('are told apart from then on', async () => {
		await shared();
		forget();
		await syncBoth();
		await laptop.edit('Quiz', 'Laptop');
		await desktop.edit('Quiz', 'Desktop');
		await expectEverywhere('Desktop', other('Laptop'));
	});

	it('do not replace what a device edited that did keep count', async () => {
		await shared();
		await desktop.edit('Quiz', 'Desktop');
		await desktop.edit('Desktop', 'Desktop');
		forget();
		await laptop.edit('Quiz', 'Laptop');
		await laptop.sync();
		await desktop.edit('Desktop', 'Desktop 2');
		await expectEverywhere('Desktop 2', other('Laptop'));
	});

	it('are both kept when their numbers and times tell', async () => {
		await shared();
		await laptop.edit('Quiz', 'Laptop');
		await laptop.sync();
		await desktop.edit('Quiz', 'Desktop');
		forget();
		await expectEverywhere('Desktop', other('Laptop'));

		await laptop.edit('Desktop', 'Laptop');
		await laptop.edit('Laptop', 'Laptop');
		await laptop.sync();
		await desktop.edit('Desktop', 'Desktop 2');
		forget();
		await expectEverywhere('Desktop 2', other('Laptop'), `${other('Laptop')} 2`);
	});
});

describe('a quiz open in the editor', () => {
	/** What the editor does about its quiz, without the page around it. */
	class Editor {
		private readonly tabs: BroadcastChannel;
		typing?: string;
		heard: EditorMessage[] = [];

		constructor(
			private readonly device: Device,
			readonly id: number,
			public quiz: ExportedFuiz
		) {
			this.tabs = new BroadcastChannel(`fuiz-quiz-${id}`);
			this.tabs.onmessage = async ({ data }) => {
				this.heard.push(data);
				if (data === 'save') return await this.save();
				const stored = await getCreation(id, device.db);
				if (!stored || this.typing !== undefined) return;
				this.quiz = stored;
			};
		}

		async save() {
			if (this.typing === undefined) return;
			this.quiz = {
				...this.quiz,
				versionId: this.quiz.versionId + 1,
				lastEdited: this.device.time(),
				config: content(this.typing)
			};
			this.typing = undefined;
			await updateCreation(this.id, this.quiz, this.device.withBackup);
		}

		close() {
			this.tabs.close();
		}
	}

	const open = async (device: Device, title: string) =>
		new Editor(device, ...(await device.find(title)));

	it('takes over a newer version when nothing is being typed', async () => {
		await shared();
		const editor = await open(desktop, 'Quiz');
		await laptop.edit('Quiz', 'Laptop');
		await laptop.sync();
		await desktop.sync();
		await settle();
		expect(editor.quiz.config.title).toBe('Laptop');
		editor.typing = 'Desktop';
		await editor.save();
		await settle();
		editor.close();
		await expectEverywhere('Desktop');
	});

	it('hears of one also when it was opened without a sync', async () => {
		await shared();
		await laptop.edit('Quiz', 'Laptop');
		await laptop.sync();
		const editor = await open(desktop, 'Quiz');
		catchUpWithBackup(editor.quiz, editor.id, desktop.withBackup);
		await settle();
		expect(editor.quiz.config.title).toBe('Laptop');
		editor.close();
		await expectEverywhere('Laptop');
	});

	it('keeps what is being typed, and the newer version beside it', async () => {
		await shared();
		const editor = await open(desktop, 'Quiz');
		await laptop.edit('Quiz', 'Laptop');
		await laptop.sync();
		editor.typing = 'Desktop';
		await desktop.sync();
		await settle();
		expect(editor.quiz.config.title).toBe('Desktop');
		expect(editor.heard.at(-1)).toMatchObject({ kept: other('Laptop') });
		editor.close();
		await expectEverywhere('Desktop', other('Laptop'));
	});

	it('keeps what was typed over a newer version it had not heard of', async () => {
		await shared();
		const editor = await open(desktop, 'Quiz');
		// asleep, so that it hears nothing
		editor.close();
		await laptop.edit('Quiz', 'Laptop');
		await laptop.sync();
		await desktop.sync();
		expect(await desktop.titles()).toEqual(['Laptop']);
		editor.typing = 'Desktop';
		await editor.save();
		await settle();
		await expectEverywhere('Desktop', other('Laptop'));
	});

	/** The phone has the copy of an earlier version, but still a later one in the quiz's place */
	async function copyAboutToBeReplaced() {
		const phone = new Device();
		await shared();
		await phone.sync();
		await laptop.edit('Quiz', 'One');
		await laptop.sync();
		await phone.sync();
		await desktop.edit('Quiz', 'Desktop');
		await desktop.sync();
		await phone.edit('One', 'Two');
		google.before = async (_, path) =>
			path === 'fuiz/q' ? new Response(null, { status: 500 }) : undefined;
		await phone.sync().catch(() => {});
		google.before = async () => undefined;
		expect(await phone.titles()).toEqual([other('One'), 'Two'].sort());
		return phone;
	}

	it('keeps what is being typed in a copy that a later one takes the place of', async () => {
		const phone = await copyAboutToBeReplaced();
		const editor = await open(phone, other('One'));
		editor.typing = 'Typed';
		await phone.sync();
		await settle();
		editor.close();
		expect(await phone.titles()).toEqual(['Two', 'Typed', other('Desktop')].sort());
	});

	it('shows the later one when nothing is being typed in the copy', async () => {
		const phone = await copyAboutToBeReplaced();
		await desktop.edit('Desktop', 'Desktop 2');
		await desktop.sync();
		const editor = await open(phone, other('One'));
		await phone.sync();
		await settle();
		expect(editor.quiz.config.title).toBe(other('Two'));
		editor.close();
	});
});

describe('a file in Drive that says nothing about its version', () => {
	it('comes down and does not keep the others from it', async () => {
		await laptop.add('Quiz');
		google.files.push({
			id: 'bare',
			name: 'bare',
			mimeType: 'application/json',
			content: JSON.stringify(content('Bare'))
		});
		await expectEverywhere('Bare', 'Quiz');
		await desktop.edit('Bare', 'Edited');
		await expectEverywhere('Edited', 'Quiz');
	});
});

describe('a search in Drive that is behind', () => {
	/** What was found when it was last up to date */
	const behind = () => {
		const files = structuredClone(google.files);
		const found = google.found;
		google.found = (key, value) => files.filter((file) => file[key] === value);
		return () => {
			google.found = found;
		};
	};

	it('does not give what is in a file the number of an earlier version', async () => {
		await shared();
		const catchUp = behind();
		await laptop.edit('Quiz', 'Laptop');
		await laptop.sync();
		const remote = new GoogleDriveSync();
		expect(await remote.get('q')).toMatchObject({ versionId: 1, config: { title: 'Laptop' } });
		catchUp();
	});
});

describe('many quizzes', () => {
	it('come down once each, also when two tabs sync at once', async () => {
		for (let i = 0; i < 30; i++) await laptop.add(`Quiz ${i}`, `q${i}`);
		await laptop.sync();
		await Promise.all([desktop.sync(), desktop.sync()]);
		expect(await desktop.titles()).toHaveLength(30);
		await expectEverywhere(...(await laptop.titles()));
	});
});

describe('anything at all', () => {
	/** Repeatable chance */
	const chance = (seed: number) => () => {
		seed = (seed * 1103515245 + 12345) % 2147483648;
		return seed / 2147483648;
	};

	/** Every edit adds a word, so that what a version has in it can be read off. */
	const words = async (device: Device) =>
		Promise.all(
			(await getLocalCreations(device.db)).map(async ({ id }) => {
				const slide = (await getCreation(id, device.db))?.config.slides[0];
				return (slide as { InfoSlide: { body: string } }).InfoSlide.body.split(' ').filter(Boolean);
			})
		);

	const run = async (seed: number, count: number) => {
		google.files = [];
		const next = chance(seed);
		const devices = Array.from({ length: count }, () => new Device());
		const pick = <T>(list: T[]) => list[Math.floor(next() * list.length)];
		await devices[0].add('Quiz');
		for (const device of devices) await device.sync();
		for (const device of devices) device.clock = Math.round((next() - 0.5) * 20_000);
		const written: string[] = [];
		for (let i = 0; i < 25; i++) {
			const device = pick(devices);
			if (next() < 0.5) {
				const { id } = pick(await getLocalCreations(device.db));
				const quiz = await getCreation(id, device.db);
				if (!quiz) continue;
				const word = `w${i}`;
				written.push(word);
				const slide = quiz.config.slides[0] as unknown as { InfoSlide: { body: string } };
				slide.InfoSlide.body += ` ${word}`;
				await updateCreation(
					id,
					{ ...quiz, versionId: quiz.versionId + 1, lastEdited: device.time() },
					next() < 0.3 ? device.withBackup : device.db
				);
				// With three, others go on while it is on its way
				await (count === 2 ? settle() : Bun.sleep(next() * 6));
			} else {
				let left = next() < 0.4 ? Math.floor(next() * 6) : Infinity;
				const lost = next() < 0.5 ? 'before' : 'after';
				google[lost] = async () => {
					if (left-- <= 0) throw new TypeError('Failed to fetch');
					return undefined as never;
				};
				await device.sync().catch(() => {});
				google[lost] = async () => undefined as never;
			}
		}
		await settle();
		for (let round = 0; round < 3; round++) for (const device of devices) await device.sync();
		const all = await Promise.all(devices.map(words));
		const sorted = all.map((quizzes) => quizzes.map((quiz) => quiz.join(' ')).sort());
		expect(sorted[1]).toEqual(sorted[0]);
		expect(sorted.at(-1)).toEqual(sorted[0]);
		// Nothing that was written is gone
		expect(written.filter((word) => !all[0].flat().includes(word))).toEqual([]);
		if (count > 2) return;
		// and no quiz is there that another has all of in it
		const within = all[0].filter((quiz, i) =>
			all[0].some((bigger, j) => i !== j && quiz.every((word) => bigger.includes(word)))
		);
		expect(within).toEqual([]);
	};

	const seeds = Number(process.env.SEEDS ?? 8);
	for (let seed = 1; seed <= seeds; seed++) {
		it(`loses nothing on three devices (${seed})`, () => run(seed, 3));
		it(`loses nothing and copies nothing twice on two (${seed})`, () => run(seed, 2), 20_000);
	}
});
