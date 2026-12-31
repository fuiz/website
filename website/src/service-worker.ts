/// <reference types="@sveltejs/kit" />
/// <reference no-default-lib="true"/>
/// <reference lib="esnext" />
/// <reference lib="webworker" />

/**
 * Opens the pages about somebody's own quizzes when there is no connection. Only whoever has
 * quizzes, or has Fuiz as an app, gets this (lib/offline/register.ts).
 *
 * With a connection every page comes from the server, so nobody is left with an old version. The
 * copy kept here is all of one version, and stands in only when the server doesn't answer. A newer
 * one is fetched whole in the background, and takes over once no page of the old one is open.
 */

import { build, version } from '$service-worker';
import { dataFor, filesIn, inLanguage, isLocal, pathOf } from './lib/offline/fallback';
import { LANGUAGE, LANGUAGE_CACHE } from './lib/offline/names';
import { baseLocale, locales } from './lib/paraglide/runtime';

const worker = self as unknown as ServiceWorkerGlobalScope;

const CACHE = `fuiz-${version}`;
const SHELL = '/offline/shell';
const LAYOUT = '/offline/layout';
/** Not named after what is in them, so the server is asked first */
const CHANGING = ['/favicon.svg', '/favicon.ico', '/icon-192.png', '/manifest.webmanifest'];
/** Longer than that, and a page that can do without the server does */
const PATIENCE_MS = 6_000;

/** Without what only games have, music and the client, and fonts for browsers too old for this */
const files = build.filter((file) => !/\.(mp3|wasm|woff)$/.test(file));
const kept = new Set(files);

async function fetched(url: string, init?: RequestInit): Promise<Response> {
	const response = await fetch(url, init);
	if (!response.ok) throw new Error(`${url} gave ${response.status}`);
	return response;
}

/** From an older version kept here if that has it: its name says what is in it */
async function keepFile(cache: Cache, url: string) {
	await cache.put(url, (await caches.match(url)) ?? (await fetched(url)));
}

async function install() {
	const cache = await caches.open(CACHE);
	// A page that isn't made on the server comes without content, and does for every address
	const shell = await (await fetched('/quiz/0', { cache: 'no-store' })).text();
	if (filesIn(shell).some((file) => !build.includes(file))) {
		// Another version was published just now. The browser tries again with that one.
		throw new Error('the page is of another version');
	}
	const { nodes } = await (await fetched('/create/__data.json', { cache: 'no-store' })).json();
	await cache.put(SHELL, new Response(shell));
	await cache.put(LAYOUT, Response.json(nodes[1]));

	const missing = [...files, ...CHANGING];
	const next = async () => {
		for (let url = missing.pop(); url; url = missing.pop()) {
			await (kept.has(url) ? keepFile(cache, url) : cache.put(url, await fetched(url)));
		}
	};
	// A few at a time, as somebody is using the page meanwhile
	await Promise.all(Array.from({ length: 6 }, next));
}

async function activate() {
	for (const name of await caches.keys()) {
		if (name !== CACHE && name !== LANGUAGE_CACHE) await caches.delete(name);
	}
	// Also for the page that asked for this, which may lose its connection before the next one
	await worker.clients.claim();
}

/** When the server was last given up on */
let gaveUpAt = 0;

/** The server's answer, or an error where another one will do and it takes too long or is broken */
async function fromServer(request: Request, canWait: boolean): Promise<Response> {
	if (canWait) return fetch(request);
	// A page asks for its data next, which isn't worth another wait
	if (request.mode !== 'navigate' && Date.now() - gaveUpAt < 2_000) throw new Error('no answer');
	const giveUp = new AbortController();
	const timer = setTimeout(() => giveUp.abort(), PATIENCE_MS);
	try {
		const response = await fetch(request, { signal: giveUp.signal });
		if (response.status >= 500) throw new Error(`the server gave ${response.status}`);
		return response;
	} catch (error) {
		gaveUpAt = Date.now();
		throw error;
	} finally {
		clearTimeout(timer);
	}
}

async function page(request: Request, url: URL): Promise<Response> {
	const { locale, path } = pathOf(url.pathname, locales);
	try {
		return await fromServer(request, !isLocal(path));
	} catch (error) {
		const cache = await caches.open(CACHE);
		const shell = await cache.match(SHELL);
		if (!shell) throw error;
		if (!locale) {
			// The server would have sent them to the page in their language
			const chosen = await (await caches.match(LANGUAGE))?.text();
			if (chosen && chosen !== baseLocale) {
				return Response.redirect(`/${chosen}${path === '/' ? '' : path}${url.search}`);
			}
		}
		return new Response(inLanguage(await shell.text(), locale ?? baseLocale), {
			headers: { 'Content-Type': 'text/html; charset=utf-8' }
		});
	}
}

async function data(request: Request, url: URL): Promise<Response> {
	const { locale, path } = pathOf(url.pathname, locales);
	try {
		return await fromServer(request, !isLocal(path));
	} catch (error) {
		const layout = await (await caches.open(CACHE)).match(LAYOUT);
		const answer = layout && dataFor(path, locale, await layout.json());
		if (!answer) throw error;
		return Response.json(answer);
	}
}

async function changing(request: Request): Promise<Response> {
	try {
		return await fetch(request);
	} catch (error) {
		const response = await caches.match(request);
		if (!response) throw error;
		return response;
	}
}

worker.addEventListener('install', (event) => event.waitUntil(install()));
worker.addEventListener('activate', (event) => event.waitUntil(activate()));

worker.addEventListener('fetch', (event) => {
	const { request } = event;
	const url = new URL(request.url);
	if (request.method !== 'GET' || url.origin !== location.origin) return;
	// Logging in, backups and the library are between the page and the server
	if (url.pathname.startsWith('/api/')) return;

	if (request.mode === 'navigate') event.respondWith(page(request, url));
	else if (url.pathname.endsWith('/__data.json')) event.respondWith(data(request, url));
	else if (kept.has(url.pathname)) {
		event.respondWith(caches.match(url.pathname).then((file) => file ?? fetch(request)));
	} else if (CHANGING.includes(url.pathname)) event.respondWith(changing(request));
});
