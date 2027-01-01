import type { Rpc, Service } from '@cloudflare/workers-types';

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
	/** What was built, or '' on one's own computer. vite.config.ts sets it */
	const __COMMIT__: string;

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
		interface Platform {
			env?: {
				COUNTER?: CounterWorker;
				/** The library server */
				LIBRARY?: { fetch(url: string, init: { headers: HeadersInit }): Promise<Response> };
			};
		}
	}
}
