import { paraglideVitePlugin } from '@inlang/paraglide-js';
import { sveltekit } from '@sveltejs/kit/vite';
import { FileSystemIconLoader } from 'unplugin-icons/loaders';
import Icons from 'unplugin-icons/vite';
import { defineConfig } from 'vite';
import { SvelteTitleCompiler } from './icon-compiler.js';
import { paraglideOptions } from './paraglide.config.js';

export default defineConfig({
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
	plugins: [
		sveltekit(),
		Icons({
			compiler: SvelteTitleCompiler,
			customCollections: {
				custom: FileSystemIconLoader('./src/lib/assets/icons'),
				ui: FileSystemIconLoader('./src/lib/assets/ui-icons')
			}
		}),
		paraglideVitePlugin(paraglideOptions)
	]
});
