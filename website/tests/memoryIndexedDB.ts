/**
 * Just enough of IndexedDB, kept in memory, for the storage to be tested as it is: transactions
 * run one after the other, end once nothing more is asked of them, and take everything back when
 * they fail.
 */
type Rows = Map<IDBValidKey, unknown>;

class MemoryRequest extends EventTarget {
	result: unknown = undefined;
	error: unknown = null;
}

class MemoryTransaction extends EventTarget {
	error: unknown = null;
	private readonly asked: (() => void)[] = [];

	constructor(
		private readonly stores: Map<string, Rows>,
		private readonly nextKeys: Map<string, number>,
		private readonly isFull: () => boolean
	) {
		super();
	}

	commit() {}

	objectStore(name: string) {
		const rows = this.stores.get(name);
		if (!rows) throw new Error(`no store called ${name}`);
		const ask = (answer: () => unknown) => {
			const request = new MemoryRequest();
			this.asked.push(() => {
				request.result = answer();
				request.dispatchEvent(new Event('success'));
			});
			return request;
		};
		return {
			get: (key: IDBValidKey) => ask(() => structuredClone(rows.get(key))),
			count: (key: IDBValidKey) => ask(() => Number(rows.has(key))),
			getAll: () => ask(() => structuredClone([...rows.values()])),
			getAllKeys: () => ask(() => [...rows.keys()]),
			delete: (key: IDBValidKey) => ask(() => void rows.delete(key)),
			put: (value: unknown, given?: IDBValidKey) => {
				const copy = structuredClone(value);
				return ask(() => {
					if (this.isFull()) throw new DOMException('full', 'QuotaExceededError');
					const key = given ?? (this.nextKeys.get(name) ?? 0) + 1;
					if (typeof key === 'number') {
						this.nextKeys.set(name, Math.max(key, this.nextKeys.get(name) ?? 0));
					}
					rows.set(key, copy);
					return key;
				});
			}
		};
	}

	async run() {
		const before = [...this.stores].map(([name, rows]) => [name, new Map(rows)] as const);
		try {
			for (let next = this.asked.shift(); next; next = this.asked.shift()) {
				next();
				// What awaits this one gets to ask for more
				await new Promise((resolve) => setImmediate(resolve));
			}
			this.dispatchEvent(new Event('complete'));
		} catch (error) {
			this.error = error;
			for (const [name, rows] of before) {
				const store = this.stores.get(name);
				store?.clear();
				for (const [key, value] of rows) store?.set(key, value);
			}
			this.dispatchEvent(new Event('abort'));
		}
	}
}

export function memoryDatabase() {
	const stores = new Map<string, Rows>(
		['creations', 'images', 'reports'].map((name) => [name, new Map()])
	);
	const nextKeys = new Map<string, number>();
	let last: Promise<void> = Promise.resolve();
	const disk = { full: false };
	const database = {
		transaction: () => {
			const transaction = new MemoryTransaction(stores, nextKeys, () => disk.full);
			last = last.then(() => transaction.run());
			return transaction;
		}
	} as unknown as IDBDatabase;
	return { database, stores, disk };
}
