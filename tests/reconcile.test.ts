import { afterEach, describe, expect, it } from 'bun:test';
import type { InternalFuizMetadata } from '../src/lib/storage';
import { deletedHere, reconcile, type SyncEntity } from '../src/lib/storage/utils';

type Item = InternalFuizMetadata & { text: string };
const item = (uniqueId: string, versionId: number, text = ''): Item => ({
	uniqueId,
	versionId,
	lastEdited: 0,
	text
});

function setup(onLocal: Item[], onRemote: Item[]) {
	const local = new Map(onLocal.map((value, key) => [key, value]));
	const remote = new Map(onRemote.map((value) => [value.uniqueId, value]));
	const writes: string[] = [];
	const entity: SyncEntity<Item, { text: string }> = {
		getLocal: async (key) => local.get(key),
		addLocal: async (value) => {
			writes.push(`add ${value.uniqueId}`);
			local.set(local.size + 10, value);
			return 0;
		},
		updateLocal: async (key, value) => {
			if ((local.get(key)?.versionId ?? Infinity) >= value.versionId) return;
			writes.push(`update ${value.uniqueId}`);
			local.set(key, value);
		},
		getRemote: async (_, id) => remote.get(id),
		createRemote: async (_, id, value) => void remote.set(id, value),
		updateRemote: async (_, id, value) => void remote.set(id, value),
		deleteRemote: async (_, id) => void remote.delete(id),
		compose: (metadata, { text }) => ({ ...metadata, text }),
		mediaReferences: () => []
	};
	const sync = () =>
		reconcile({} as never, {} as never, [...remote.values()], async () => true, [...local], entity);
	return { local, remote, writes, entity, sync };
}

afterEach(() => deletedHere.clear());

describe('reconcile', () => {
	it('brings both sides to the newest of each', async () => {
		const { local, remote, writes, sync } = setup(
			[item('a', 1), item('b', 2, 'new'), item('c', 1, 'old')],
			[item('b', 1, 'old'), item('c', 2, 'new'), item('d', 1)]
		);
		await sync();
		expect([...remote.keys()].sort()).toEqual(['a', 'b', 'c', 'd']);
		expect(remote.get('b')?.text).toBe('new');
		expect(local.get(2)?.text).toBe('new');
		// what is only sent is left alone here, where it may be being edited
		expect(writes.sort()).toEqual(['add d', 'update c']);
	});

	it('leaves deleted what was deleted here, and deletes it there', async () => {
		const { local, remote, sync } = setup([], [item('gone', 1), item('kept', 1)]);
		deletedHere.add('gone');
		await sync();
		expect([...local.values()].map((x) => x.uniqueId)).toEqual(['kept']);
		expect([...remote.keys()]).toEqual(['kept']);
	});

	it('keeps an edit made while a newer version was arriving', async () => {
		const { local, entity, sync } = setup([item('a', 1)], [item('a', 2, 'theirs')]);
		const { getRemote } = entity;
		entity.getRemote = async (remote, id) => {
			local.set(0, item('a', 2, 'mine'));
			return await getRemote(remote, id);
		};
		await sync();
		expect(local.get(0)?.text).toBe('mine');
	});

	it('says when something failed, having done the rest', async () => {
		const { remote, entity, sync } = setup([item('a', 1), item('b', 1)], []);
		const { createRemote } = entity;
		entity.createRemote = async (...args) => {
			if (args[1] === 'a') throw new Error('offline');
			await createRemote(...args);
		};
		expect(sync()).rejects.toThrow('offline');
		await sync().catch(() => {});
		expect([...remote.keys()]).toEqual(['b']);
	});
});
