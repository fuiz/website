import { default as cloudflareAdapter } from '@sveltejs/adapter-cloudflare';
import { default as nodeAdapter } from '@sveltejs/adapter-node';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

const adapterName = process.env.ADAPTER || 'cloudflare';

/** @type {import('@sveltejs/kit').Config} */
const config = {
	preprocess: [vitePreprocess()],

	kit: {
		adapter:
			adapterName === 'node'
				? nodeAdapter()
				: // the Worker's entry wraps the app (worker/index.ts), so the app is written elsewhere
					cloudflareAdapter({ config: 'wrangler.adapter.toml' }),

		paths: {
			relative: false
		}
	}
};

export default config;
