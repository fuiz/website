import { fileURLToPath } from 'node:url';
import { includeIgnoreFile } from '@eslint/compat';
import { defineConfig } from 'eslint/config';
import svelte from 'eslint-plugin-svelte';
import ts from 'typescript-eslint';
import svelteConfig from './svelte.config.js';

const gitignorePath = fileURLToPath(new URL('./.gitignore', import.meta.url));

export default defineConfig(includeIgnoreFile(gitignorePath), ...svelte.configs.recommended, {
	files: ['**/*.svelte', '**/*.svelte.ts', '**/*.svelte.js'],
	languageOptions: {
		parserOptions: {
			projectService: true,
			extraFileExtensions: ['.svelte'],
			parser: ts.parser,
			svelteConfig
		}
	},
	rules: {
		// Svelte's current way of writing things, over the one it replaced
		'svelte/no-at-const-tags': 'error',
		'svelte/prefer-derived-over-derived-by': 'error',
		'svelte/prefer-const': 'error',
		// A button in a form sends it unless it says otherwise
		'svelte/button-has-type': 'error',
		'svelte/no-target-blank': ['error', { allowReferrer: true }]
	}
});
