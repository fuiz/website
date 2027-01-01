import { paraglideVitePlugin } from '@inlang/paraglide-js';
import { sveltekit } from '@sveltejs/kit/vite';
import { FileSystemIconLoader } from 'unplugin-icons/loaders';
import Icons from 'unplugin-icons/vite';
import { defineConfig, type Plugin } from 'vite';
import { SvelteTitleCompiler } from './icon-compiler.js';
import { paraglideOptions } from './paraglide.config.js';

/**
 * What draws maths looks for halves of a sign, such as \uD800. The bundler can't write those down
 * and leaves something else in their place, so here they become text that only the pattern reads.
 */
const halvesOfSigns: Plugin = {
	name: 'halves-of-signs',
	enforce: 'pre',
	transform: {
		filter: { id: /temml\/dist\/temml\.mjs/ },
		handler: (code) => ({ code: code.replace(/\\u(?=D[89A-F])/g, '\\\\u'), map: null })
	}
};

export default defineConfig({
	// For the About page. GitLab sets it, so there is none on one's own computer
	define: { __COMMIT__: JSON.stringify(process.env.CI_COMMIT_SHORT_SHA ?? '') },
	build: {
		// Schools keep old iPads and Chromebooks. Without this the media queries are written in a
		// way Safari before 16.4 can't read, and every phone and tablet layout is lost there.
		cssTarget: ['chrome100', 'edge100', 'firefox100', 'safari15.4']
	},
	css: {
		// Leaves :dir() (its number is 4) as it is. It would become a list of languages, which is
		// wrong for text whose direction isn't that of its language.
		lightningcss: { exclude: 4 }
	},
	// The servers are at the website's own address, as on fuiz.org: `cargo run -p fuiz-server`
	server: {
		fs: { allow: ['../design'] },
		proxy: {
			'/api/game': { target: 'http://localhost:8080', ws: true },
			'/api/images': 'http://localhost:8080',
			'/api/library': 'http://localhost:8080',
			'/api/pictures': 'http://localhost:8080',
			'/api/git': 'http://localhost:8080',
			'/api/share': 'http://localhost:8080',
			'/api/gdrive': 'http://localhost:8080',
			'/api/onedrive': 'http://localhost:8080'
		}
	},
	// Else it is bundled ahead of time, without the plugin below
	optimizeDeps: { exclude: ['temml'] },
	plugins: [
		halvesOfSigns,
		sveltekit(),
		Icons({
			compiler: SvelteTitleCompiler,
			customCollections: {
				// Only the website has these
				custom: FileSystemIconLoader('./src/lib/assets/icons'),
				// The apps have these too
				logo: FileSystemIconLoader('../design/logo'),
				slide: FileSystemIconLoader('../design/slides'),
				symbol: FileSystemIconLoader('../design/symbols'),
				ui: FileSystemIconLoader('../design/icons')
			}
		}),
		paraglideVitePlugin(paraglideOptions)
	]
});
