// Lets scripts import server code from src/lib outside Vite, where SvelteKit
// would provide these modules: environment variables come from process.env.
import { plugin } from 'bun';

plugin({
	name: 'sveltekit env',
	setup(build) {
		for (const name of ['$env/dynamic/public', '$env/dynamic/private']) {
			build.module(name, () => ({ contents: 'export const env = process.env;', loader: 'js' }));
		}
	}
});
