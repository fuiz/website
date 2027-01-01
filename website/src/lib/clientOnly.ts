import type JSZip from 'jszip';
import { parse } from 'smol-toml';
import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import { updated } from '$app/state';
import { env } from '$env/dynamic/public';
import { stringifyToml, urlifyBase64 } from '$lib';
import { gameUrl, imagesUrl } from '$lib/addresses';
import type { GameRequest } from '$lib/client';
import { findBeside, imageType, isOwnFile, safeFileName } from '$lib/fileNames';
import { readFuiz } from '$lib/fuizFile';
import { addIds, removeIds } from '$lib/ids';
import { limits, MAX_SHARED_BYTES } from '$lib/limits';
import { prepareImage, readImage, shrinkImage } from '$lib/media/convertImage';
import * as m from '$lib/paraglide/messages.js';
import { localizeHref } from '$lib/paraglide/runtime';
import { remembered } from '$lib/remembered';
import type { Rows } from './spreadsheet/read';
import {
	allMedia,
	type Base64Media,
	type CorkboardMedia,
	type FuizConfig,
	type FuizOptions,
	type IdlessFuizConfig,
	type IdlessFullFuizConfig,
	mapIdlessSlidesMedia
} from './types';
import { fitBytes } from './typing';
import { bring } from './util';
import { wholeQuiz } from './wholeQuiz';

/** The zip library, loaded only when a fuiz is exported or imported: most pages never need it */
async function loadJSZip() {
	try {
		return (await import('jszip')).default;
	} catch (error) {
		// On a page from before an update of the site the file is gone for good, so only a
		// new page can get it. Quizzes are stored as they are edited, so nothing is lost.
		if (await updated.check().catch(() => false)) location.reload();
		throw error;
	}
}

export { addIds, limits, removeIds };

export function downloadBlob(blobs: BlobPart[], name: string, options?: FilePropertyBag) {
	const file = new File(blobs, name, options);
	const url = URL.createObjectURL(file);

	const link = document.createElement('a');
	link.style.display = 'none';
	link.href = url;
	link.download = file.name;
	document.body.appendChild(link);
	link.click();

	document.body.removeChild(link);
	// Safari only starts reading the file after the click is over
	setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function downloadTomlString(str: string, title: string) {
	downloadBlob([str], title + '.toml', { type: 'application/toml', endings: 'native' });
}

export async function createZip(fuizString: string, images: { name: string; base64: string }[]) {
	const archive = (await loadJSZip())();
	archive.file('config.toml', fuizString);

	images.forEach(({ name, base64 }) => {
		archive.file(name, base64, { base64: true });
	});

	return await archive.generateAsync({ type: 'blob', compression: 'STORE' });
}

export async function downloadFuiz(configJson: IdlessFullFuizConfig) {
	const [urlified, images] = urlifyBase64(configJson);

	if (images.length > 0) {
		downloadBlob(
			[await createZip(stringifyToml(urlified), images)],
			safeFileName(configJson.title) + '.zip'
		);
	} else {
		downloadTomlString(stringifyToml(urlified), safeFileName(urlified.title));
	}
}

/** Two quizzes called "New Quiz" would otherwise overwrite each other in the archive. */
function uniqueFileName(base: string, extension: string, used: Set<string>): string {
	let name = `${base}.${extension}`;
	let attempt = 2;
	// Windows and Macs take "Quiz" and "quiz" for the same file
	while (used.has(name.toLowerCase())) {
		name = `${base} (${attempt++}).${extension}`;
	}
	used.add(name.toLowerCase());
	return name;
}

/**
 * One archive holding every given fuiz. Each entry keeps the shape `downloadFuiz` would
 * have produced on its own: a `.zip` when the fuiz carries images, a bare `.toml` when it
 * doesn't, so unzipping once leaves files that import directly.
 */
export async function downloadFuizzes(configs: IdlessFullFuizConfig[], name = 'fuizzes') {
	if (configs.length === 0) return;
	if (configs.length === 1) return await downloadFuiz(configs[0]);

	const archive = (await loadJSZip())();
	const used = new Set<string>();

	for (const config of configs) {
		const [urlified, images] = urlifyBase64(config);
		const toml = stringifyToml(urlified);
		const base = safeFileName(config.title);

		if (images.length > 0) {
			archive.file(uniqueFileName(base, 'zip', used), await createZip(toml, images));
		} else {
			archive.file(uniqueFileName(base, 'toml', used), toml);
		}
	}

	downloadBlob(
		[await archive.generateAsync({ type: 'blob', compression: 'STORE' })],
		`${name}.zip`
	);
}

/** What was wrong with the files opened, by their names. */
export type ImportProblems = {
	/** Those that held no fuiz */
	failed: string[];
	/** Those whose fuiz mentions pictures that didn't come along */
	withoutPictures: string[];
};

/**
 * Every fuiz in a file: a bare `.toml`, a `.zip` of one fuiz and its images, an archive of
 * several, as `downloadFuizzes` makes, or a spreadsheet with a question in each row. What can't be read is noted in `problems`, and doesn't
 * keep the rest of an archive from opening.
 */
export async function loadFuizzes(
	file: Blob,
	name: string,
	problems: ImportProblems
): Promise<IdlessFullFuizConfig[]> {
	try {
		return await openFuizzes(file, name, problems);
	} catch (error) {
		console.error('Failed to open', name, error);
		problems.failed.push(name);
		return [];
	}
}

/** A name for the quiz in a file that doesn't say one */
const nameWithout = (name: string) =>
	name
		.replace(/\.[^.]*$/, '')
		.replace(/_/g, ' ')
		.trim();

/** The quiz of a spreadsheet, which most teachers already have some in. */
async function quizFrom(rows: Promise<Rows> | Rows, name: string): Promise<IdlessFullFuizConfig> {
	const [{ quizFromRows }, { ownNames }] = await Promise.all([
		import('$lib/spreadsheet/quiz'),
		import('$lib/spreadsheet/template')
	]);
	return quizFromRows(await rows, nameWithout(name), ownNames());
}

/** Saves an empty spreadsheet to write questions in, which can then be imported. */
export async function downloadSpreadsheetTemplate(name: string) {
	const [{ templateRows, xlsxFiles }, Zip] = await Promise.all([
		import('$lib/spreadsheet/template'),
		loadJSZip()
	]);
	const archive = new Zip();
	const files = xlsxFiles(templateRows(), [44, 20, 20, 20, 20, 16, 26, 44]);
	for (const [path, text] of Object.entries(files)) archive.file(path, text);
	const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
	const sheet = await archive.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' });
	downloadBlob([sheet], `${safeFileName(name)}.xlsx`, { type });
}

/** Goes by how it starts, as a phone or a mail program may have saved it under another name. */
async function isZip(file: Blob): Promise<boolean> {
	return (await file.slice(0, 2).text()) === 'PK';
}

/** A film dropped by mistake isn't read to the end just to find no fuiz in it. */
const MAX_TOML_BYTES = 200_000_000;

async function openFuizzes(
	file: Blob,
	name: string,
	problems: ImportProblems
): Promise<IdlessFullFuizConfig[]> {
	if (!(await isZip(file))) {
		if (file.size > MAX_TOML_BYTES) throw new Error('too large for a fuiz');
		if (/\.(csv|tsv)$/i.test(name) || /^text\/(csv|tab-separated-values)/.test(file.type)) {
			const { decodeText, readCsv } = await import('$lib/spreadsheet/read');
			const text = decodeText(new Uint8Array(await file.arrayBuffer()));
			return [await quizFrom(readCsv(text), name)];
		}
		return [await loadSingleToml(file, name, problems)];
	}

	const archive = await new (await loadJSZip())().loadAsync(await file.arrayBuffer());
	const paths = Object.keys(archive.files);
	if (paths.includes('xl/workbook.xml')) {
		const { readXlsx } = await import('$lib/spreadsheet/read');
		return [
			await quizFrom(
				readXlsx(paths, (path) => archive.files[path].async('string')),
				name
			)
		];
	}
	const entries = Object.values(archive.files).filter(
		(entry) => isOwnFile(entry.name) && /\.(toml|zip)$/i.test(entry.name)
	);
	if (entries.length === 0) throw new Error('no fuiz in the archive');
	if (entries.length === 1 && /\.toml$/i.test(entries[0].name)) {
		return [await loadZip(archive, name, problems)];
	}

	// One after the other, as each takes several times its size in memory while it opens
	const opened: IdlessFullFuizConfig[] = [];
	for (const entry of entries) {
		const inside = new Blob([await entry.async('arraybuffer')]);
		const insideName = entry.name.slice(entry.name.lastIndexOf('/') + 1);
		opened.push(...(await loadFuizzes(inside, insideName, problems)));
	}
	return opened;
}

async function loadZip(
	archive: JSZip,
	name: string,
	problems: ImportProblems
): Promise<IdlessFullFuizConfig> {
	const paths = Object.keys(archive.files).filter(isOwnFile);
	const quizPath = paths.find((path) => /\.toml$/i.test(path));
	if (!quizPath) throw new Error('no fuiz in the archive');

	// Decoded here, as that drops the mark Windows editors put at the start of a text
	const text = new TextDecoder().decode(await archive.files[quizPath].async('uint8array'));
	const fuiz = readFuiz(parse(text));

	/** Each picture is read once, however many slides show it. */
	const read = new Map<string, Promise<string>>();

	async function readPicture(path: string): Promise<string> {
		const original = new Blob([await archive.files[path].async('arraybuffer')], {
			type: imageType(path)
		});
		// formats Corkboard rejects are kept when they can't be converted, so the game start explains why
		const prepared = await prepareImage(original);
		const file = 'file' in prepared ? prepared.file : original;
		return `data:${file.type};base64,` + new Uint8Array(await file.arrayBuffer()).toBase64();
	}

	let missing = false;
	const opened = await mapIdlessSlidesMedia(
		fuiz,
		async (media): Promise<Base64Media | undefined> => {
			if (!media?.Image) return undefined;
			if ('Base64' in media.Image) return { Image: { Base64: media.Image.Base64 } };
			if (!('Url' in media.Image)) {
				missing = true;
				return undefined;
			}
			const { url, alt } = media.Image.Url;
			const path = findBeside(paths, quizPath, url);
			// a picture that isn't in the archive is left out rather than shown broken
			if (path === undefined) {
				missing = true;
				return undefined;
			}
			const picture = read.get(path) ?? readPicture(path);
			read.set(path, picture);
			// Known by what it shows, not by its name: two files can both hold a "photo.png"
			return { Image: { Base64: { alt, data: await picture } } };
		}
	);
	if (missing) problems.withoutPictures.push(name);
	return opened;
}

/** A fuiz on its own. The pictures it only names are in the archive it came from. */
async function loadSingleToml(
	file: Blob,
	name: string,
	problems: ImportProblems
): Promise<IdlessFullFuizConfig> {
	let missing = false;
	const opened = await mapIdlessSlidesMedia(
		readFuiz(parse(await file.text())),
		async (media): Promise<Base64Media | undefined> => {
			if (!media?.Image) return undefined;
			if ('Base64' in media.Image) return { Image: { Base64: media.Image.Base64 } };
			missing = true;
			return undefined;
		}
	);
	if (missing) problems.withoutPictures.push(name);
	return opened;
}

/** The picture at `url`, or nothing when there is none. Throws when it can't be reached. */
async function fetchPicture(url: string): Promise<string | undefined> {
	const response = await fetch(url);
	if (response.status >= 500) throw new Error(`HTTP ${response.status}`);
	if (!response.ok) {
		console.error('Failed to load image', url, response.status);
		return undefined;
	}
	const blob = await response.blob();
	return await new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.addEventListener('load', () => resolve(reader.result?.toString()));
		reader.addEventListener('error', () => reject(reader.error));
		reader.readAsDataURL(blob);
	});
}

/**
 * Library fuizzes link to their images instead of embedding them. Local quizzes
 * keep images as base64, so fetch each linked image and embed it before saving.
 * An image that is gone is left out, but one that a bad connection kept from coming
 * fails the whole import: trying again gets it.
 */
export async function embedLinkedMedia(config: IdlessFuizConfig): Promise<IdlessFullFuizConfig> {
	return await mapIdlessSlidesMedia(config, async (media): Promise<Base64Media | undefined> => {
		if (!media) return undefined;
		if ('Base64' in media.Image) return { Image: { Base64: media.Image.Base64 } };
		if ('Url' in media.Image) {
			const { url, alt } = media.Image.Url;
			const data = await fetchPicture(url);
			return data === undefined ? undefined : { Image: { Base64: { data, alt } } };
		}
		return undefined;
	});
}

/**
 * Copies text that may still be on its way, and says whether that worked. Safari lets a
 * page copy only while it handles the click, so the clipboard is handed the promise.
 */
export async function copyText(text: string | Promise<string>): Promise<boolean> {
	try {
		if (typeof text !== 'string' && typeof ClipboardItem !== 'undefined') {
			const blob = text.then((value) => new Blob([value], { type: 'text/plain' }));
			// reported by the write below; without this it would also count as unhandled
			blob.catch(() => {});
			await navigator.clipboard.write([new ClipboardItem({ 'text/plain': blob })]);
			// not every browser refuses the write when what it waits for fails
			await blob;
		} else {
			await navigator.clipboard.writeText(await text);
		}
		return true;
	} catch (error) {
		console.error('Failed to copy', error);
		return false;
	}
}

/** The fuiz holds more than a share link can */
class TooBigToShare extends Error {}

/** Quizzes made before pictures were shrunk as they are added still hold them at full size */
async function withSmallPictures(config: IdlessFullFuizConfig): Promise<IdlessFullFuizConfig> {
	return await mapIdlessSlidesMedia(config, async (media) => {
		if (!media) return undefined;
		const { data, alt } = media.Image.Base64;
		const picture = await (await fetch(data)).blob();
		const smaller = await shrinkImage(picture);
		if (smaller === picture) return media;
		return { Image: { Base64: { alt, data: (await readImage(smaller)) ?? data } } };
	});
}

async function shareURL(config: IdlessFullFuizConfig): Promise<string> {
	let body = new Blob([JSON.stringify(config)]);
	if (body.size > MAX_SHARED_BYTES) {
		body = new Blob([JSON.stringify(await withSmallPictures(config))]);
	}
	if (body.size > MAX_SHARED_BYTES) throw new TooBigToShare();
	const res = await fetch('/api/share', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body
	});
	if (res.status === 413) throw new TooBigToShare();
	if (!res.ok) throw new Error(`HTTP ${res.status}`);
	return env.PUBLIC_PLAY_URL + '/share/' + (await res.json());
}

/** Whether a link was copied, or that the fuiz is too big for one */
export type ShareResult = boolean | 'too-big';

/** Puts a fuiz up to share and copies its link. */
export async function shareAndCopyURL(
	config: IdlessFullFuizConfig | Promise<IdlessFullFuizConfig>
): Promise<ShareResult> {
	let tooBig = false;
	const url = Promise.resolve(config)
		.then(shareURL)
		.catch((error) => {
			tooBig = error instanceof TooBigToShare;
			throw error;
		});
	return (await copyText(url)) || (tooBig && 'too-big');
}

/**
 * Which local creation a game was launched from. The backend is never told, so this is
 * stashed alongside the watcher id and read back when the game ends, and it's what lets a
 * saved report link to the quiz that produced it, and it survives a mid-game reload.
 */
export type FuizOrigin = { uniqueId: string; versionId: number };

export function getFuizOrigin(code: string): FuizOrigin | undefined {
	const raw = remembered.get(code + '_fuiz');
	if (!raw) return undefined;
	try {
		return JSON.parse(raw) as FuizOrigin;
	} catch {
		return undefined;
	}
}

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
	if (origin) {
		remembered.set(game_id + '_fuiz', JSON.stringify(origin));
	} else {
		// Codes come round again, and this one may have been another quiz's.
		remembered.forget(game_id + '_fuiz');
	}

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
