import { default as cloudflareAdapter } from '@sveltejs/adapter-cloudflare';
import { default as nodeAdapter } from '@sveltejs/adapter-node';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

const adapterName = process.env.ADAPTER || 'cloudflare';

/** @type {import('@sveltejs/kit').Config} */
const config = {
	preprocess: [vitePreprocess()],

	kit: {
		adapter: adapterName === 'node' ? nodeAdapter() : cloudflareAdapter(),

		// What the apps look like too
		alias: { $design: '../design' },

		// Only whoever has quizzes gets it: lib/offline/register.ts
		serviceWorker: { register: false },

		paths: {
			relative: false
		},

		// Every style of the first page comes with it instead of in some twenty files that a
		// slow connection has to fetch before anything shows
		inlineStyleThreshold: 100_000
	}
};

export default config;
