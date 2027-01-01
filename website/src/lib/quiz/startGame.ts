import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import { gameUrl, imagesUrl } from '$lib/addresses';
import type { GameRequest } from '$lib/client';
import { limits } from '$lib/limits';
import { shrinkImage } from '$lib/media/convertImage';
import * as m from '$lib/paraglide/messages.js';
import { localizeHref } from '$lib/paraglide/runtime';
import { remembered } from '$lib/remembered';
import { fitBytes } from '$lib/text/typing';
import {
	allMedia,
	type Base64Media,
	type CorkboardMedia,
	type FuizConfig,
	type FuizOptions,
	type IdlessFuizConfig,
	type IdlessFullFuizConfig,
	mapIdlessSlidesMedia
} from '$lib/types';
import { bring } from '$lib/util';
import { type FuizOrigin, keepFuizOrigin } from './fuizOrigin';
import { removeIds } from './ids';
import { wholeQuiz } from './wholeQuiz';

/** How long to wait for a game to be made, as a weak signal can leave a request hanging. */
const START_PATIENCE_MS = 30_000;

async function playJsonString(
	config: string,
	origin?: FuizOrigin,
	signal?: AbortSignal
): Promise<undefined | string> {
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), START_PATIENCE_MS);
	const res = await bring(gameUrl('/add'), {
		method: 'POST',
		signal: controller.signal,
		mode: 'cors',
		headers: {
			'Content-Type': 'application/json'
		},
		body: config
	});
	clearTimeout(timer);
	if (signal?.aborted) return undefined;

	if (res === undefined) return m.cannot_connect();
	if (!res.ok) {
		console.error('Failed to start the game', res.status, await res.text());
		return m.start_game_failed();
	}

	const { game_id, watcher_id } = await res.json();

	remembered.set(game_id + '_host', watcher_id);
	keepFuizOrigin(game_id, origin);

	wholeQuiz.keep(game_id, JSON.parse(config).config);

	await goto(resolve(localizeHref('/host/' + game_id)));
}

class ImageUploadError extends Error {
	/** Which slide the image is on, from 0; filled in by `mapIdlessSlidesMedia` */
	slideIndex: number | undefined;

	constructor(message: string) {
		super(message);
		this.name = 'ImageUploadError';
		this.slideIndex = undefined;
	}
}

async function getBackendMedia(
	media: Base64Media | undefined
): Promise<CorkboardMedia | undefined> {
	if (!media) {
		return undefined;
	}
	const { data, alt } = media.Image.Base64;

	const imageRes = await bring(data);
	if (!imageRes) throw new ImageUploadError('Unreadable image');

	const formData = new FormData();
	// quizzes made before pictures were shrunk as they were added still hold full-size ones
	formData.append('image', await shrinkImage(await imageRes.blob()));

	const res = await bring(imagesUrl('/upload'), {
		method: 'POST',
		mode: 'cors',
		body: formData
	});

	if (res === undefined) {
		throw new ImageUploadError('Inaccessible Corkboard Server');
	}

	if (!res.ok) {
		throw new ImageUploadError('Server Error: ' + res.status + ' ' + (await res?.text()));
	}

	const id = await res.json();
	if (!id) {
		throw new ImageUploadError('No ID returned');
	}

	return {
		Image: {
			Corkboard: { id, alt: fitBytes(alt, limits.fuiz.maxImageAltLength) }
		}
	};
}

/** Where `playIdlessConfig` is in starting a game, for showing progress to the host. */
export type StartProgress =
	| { phase: 'uploading'; done: number; total: number }
	| { phase: 'creating' };

async function getBackendConfig(
	config: IdlessFullFuizConfig,
	onProgress: (progress: StartProgress) => void
): Promise<IdlessFuizConfig> {
	const total = config.slides.flatMap(allMedia).length;
	let done = 0;
	if (total > 0) onProgress({ phase: 'uploading', done, total });
	return await mapIdlessSlidesMedia(config, async (media) => {
		const backendMedia = await getBackendMedia(media);
		if (media) onProgress({ phase: 'uploading', done: ++done, total });
		return backendMedia;
	});
}

/** What the server takes to open a game. */
const requestFor = (config: IdlessFuizConfig, options: FuizOptions) =>
	JSON.stringify({ config, options } satisfies GameRequest);

export async function playIdlessConfig(
	config: IdlessFullFuizConfig,
	options: FuizOptions,
	origin?: FuizOrigin,
	onProgress: (progress: StartProgress) => void = () => {},
	/** Last changes to the slides, made once images are up so that a problem with one can
	 *  name its slide by the number the host knows */
	arrange: (config: IdlessFuizConfig) => IdlessFuizConfig = (config) => config,
	/** Aborted when the host leaves the page, so the game doesn't open over the next one */
	signal?: AbortSignal
): Promise<undefined | string> {
	let backendReadyConfig: IdlessFuizConfig;
	try {
		backendReadyConfig = await getBackendConfig(config, onProgress);
	} catch (error) {
		console.error('Failed to upload an image', error);
		if (error instanceof ImageUploadError && error.slideIndex !== undefined) {
			return m.image_upload_failed({ number: error.slideIndex + 1 });
		}
		return m.start_game_failed();
	}
	if (signal?.aborted) return undefined;
	onProgress({ phase: 'creating' });
	try {
		return await playJsonString(
			requestFor(
				arrange({
					...backendReadyConfig,
					title: fitBytes(backendReadyConfig.title, limits.fuiz.maxTitleLength)
				}),
				options
			),
			origin,
			signal
		);
	} catch (error) {
		console.error('Failed to start the game', error);
		return m.start_game_failed();
	}
}

export async function playBackendReadyIdConfig(
	config: FuizConfig,
	options: FuizOptions,
	origin?: FuizOrigin
): Promise<undefined | string> {
	try {
		return await playJsonString(requestFor(removeIds(config), options), origin);
	} catch (error) {
		console.error('Failed to start the game', error);
		return m.start_game_failed();
	}
}
