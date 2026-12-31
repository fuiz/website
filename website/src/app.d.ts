import type {
	Ai,
	D1Database,
	KVNamespace,
	Queue,
	R2Bucket,
	Rpc,
	Service
} from '@cloudflare/workers-types';
import type { BaseAI } from '$lib/ai/base';
import type { BaseBlobStorage } from '$lib/blob/base';
import type { BaseDatabase } from '$lib/db/base';
import type { BaseKVStore } from '$lib/kv/base';
import type { SyncQueue } from '$lib/scripts/syncQueue';
import type { SyncTask } from '$lib/scripts/syncTasks';

type CountersObject = {
	[key: string]: number;
};

type CounterService = {
	getAllCounts(): Promise<CountersObject>;
};

export type CloudflareWorkerEntrypoint<T> = {
	[Rpc.__WORKER_ENTRYPOINT_BRAND]: never; // To satisfy the Cloudflare type system.
} & T;

type CounterWorker = Service<CloudflareWorkerEntrypoint<CounterService>>;

// See https://kit.svelte.dev/docs/types#app
// for information about these interfaces
declare global {
	namespace svelteHTML {
		interface HTMLAttributes {
			interestfor?: string;
			/** From svelte-dnd-action, while an item is dragged and once it is dropped. */
			onconsider?: (event: CustomEvent<DndEvent<any>>) => void;
			onfinalize?: (event: CustomEvent<DndEvent<any>>) => void;
		}
	}
	namespace App {
		// interface Error {}
		interface PageData {
			/** The picture shown where a link to the page is shared */
			preview?: { src: string; alt: string };
		}
		interface Locals {
			ai?: BaseAI;
			blobStorage?: BaseBlobStorage;
			database?: BaseDatabase;
			shareStore?: BaseKVStore;
			publishJobsStore?: BaseKVStore;
			syncQueue?: SyncQueue;
		}
		interface Platform {
			ctx?: { waitUntil(promise: Promise<unknown>): void };
			env?: {
				BUCKET?: R2Bucket;
				PUBLISH_JOBS?: KVNamespace;
				DATABASE?: D1Database;
				MAP?: KVNamespace;
				AI?: Ai;
				COUNTER?: CounterWorker;
				/** The library server */
				LIBRARY?: { fetch(url: string): Promise<Response> };
				SYNC_QUEUE?: Queue<SyncTask>;
			};
		}
	}
}
