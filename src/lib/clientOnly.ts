import type JSZip from 'jszip';
import { parse } from 'smol-toml';
import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import { env } from '$env/dynamic/public';
import { stringifyToml, urlifyBase64 } from '$lib';
import { prepareImage } from '$lib/media/convertImage';
import { localizeHref } from '$lib/paraglide/runtime';
import {
	type Base64Media,
	type CorkboardMedia,
	type FuizConfig,
	type FuizOptions,
	type GenericFuizConfig,
	type GenericIdlessFuizConfig,
	type GenericIdlessSlide,
	type GenericSlide,
	getBody,
	getQuestionType,
	getTitle,
	type IdlessFuizConfig,
	type IdlessFullFuizConfig,
	mapIdlessSlidesMedia,
	type QuestionType
} from './types';
import { bring } from './util';

/** The zip library, loaded only when a fuiz is exported or imported: most pages never need it */
const loadJSZip = async () => (await import('jszip')).default;

export { limits } from './limits';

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
	window.URL.revokeObjectURL(url);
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
		downloadBlob([await createZip(stringifyToml(urlified), images)], configJson.title + '.zip');
	} else {
		downloadTomlString(stringifyToml(urlified), urlified.title);
	}
}

/** A title can hold anything, including `/`, which would become a folder inside the zip. */
const ILLEGAL_FILENAME_CHARS = '\\/:*?"<>|';

function safeFileName(name: string): string {
	const cleaned = [...name]
		.filter((char) => char >= ' ' && !ILLEGAL_FILENAME_CHARS.includes(char))
		.join('')
		// Stripping a character can leave the spaces that surrounded it doubled up.
		.replace(/\s+/g, ' ')
		.trim();
	return cleaned || 'fuiz';
}

/** Two quizzes called "New Quiz" would otherwise overwrite each other in the archive. */
function uniqueFileName(base: string, extension: string, used: Set<string>): string {
	let name = `${base}.${extension}`;
	let attempt = 2;
	while (used.has(name)) {
		name = `${base} (${attempt++}).${extension}`;
	}
	used.add(name);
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

/** Throws unless what a file held is a fuiz, as any other TOML parses just as well. */
function checkFuiz<T extends IdlessFuizConfig>(config: T): T {
	if (typeof config.title !== 'string' || !Array.isArray(config.slides)) {
		throw new Error('not a fuiz');
	}
	return config;
}

/**
 * Every fuiz in a file: a bare `.toml`, a `.zip` of one fuiz and its images, or an archive of
 * several, as `downloadFuizzes` makes. Throws when there is none to be had.
 */
export async function loadFuizzes(file: Blob, name: string): Promise<IdlessFullFuizConfig[]> {
	if (!name.toLowerCase().endsWith('.zip')) return [await loadSingleToml(file)];

	const archive = await new (await loadJSZip())().loadAsync(file);
	const entries = Object.values(archive.files).filter((entry) => /\.(toml|zip)$/i.test(entry.name));
	if (entries.length === 0) throw new Error('no fuiz in the archive');
	if (entries.length === 1 && entries[0].name.endsWith('.toml')) return [await loadZip(archive)];

	return (
		await Promise.all(
			entries.map(async (entry) => loadFuizzes(await entry.async('blob'), entry.name))
		)
	).flat();
}

async function loadZip(archive: JSZip): Promise<IdlessFullFuizConfig> {
	const mimetypes = new Map([
		['apng', 'image/apng'],
		['avif', 'image/avif'],
		['gif', 'image/gif'],
		['jpg', 'image/jpeg'],
		['png', 'image/png'],
		['svg', 'image/svg+xml'],
		['webp', 'image/webp']
	]);

	const images = Object.keys(archive.files)
		.filter((name) => !name.endsWith('.toml'))
		.map((name) => ({
			name,
			file: archive.files[name]
		}));

	const fuiz = Object.keys(archive.files)
		.filter((name) => name.endsWith('.toml'))
		.map((name) => archive.files[name])
		.at(0);

	const betterImages: { name: string; base64: string }[] = [];

	for (const { name, file } of images) {
		const original = new Blob([await file.async('arraybuffer')], {
			type: mimetypes.get(file.name.split('.').at(-1) ?? 'png')
		});
		// formats Corkboard rejects are kept when they can't be converted, so the game start explains why
		const prepared = await prepareImage(original);
		const image = 'file' in prepared ? prepared.file : original;
		const base64 =
			'data:' + image.type + ';base64,' + new Uint8Array(await image.arrayBuffer()).toBase64();
		betterImages.push({ name, base64 });
	}

	if (!fuiz) throw new Error('no fuiz in the archive');

	const str = await fuiz.async('string');
	const detomlified = checkFuiz(parse(str) as IdlessFuizConfig);

	const unurlify = (imageUrl: string): string => {
		return betterImages.find(({ name }) => name === imageUrl)?.base64 ?? '';
	};

	return await mapIdlessSlidesMedia(detomlified, async (media) => {
		if (media?.Image && 'Url' in media.Image) {
			return {
				Image: {
					Base64: {
						alt: media.Image.Url.alt,
						data: unurlify(media.Image.Url.url),
						hash: media.Image.Url.url.split('.')[0]
					}
				}
			};
		}
		return undefined;
	});
}

async function loadSingleToml(file: Blob) {
	const str = await file.text();
	return checkFuiz(parse(str) as IdlessFullFuizConfig);
}

/**
 * Library fuizzes link to their images instead of embedding them. Local quizzes
 * keep images as base64, so fetch each linked image and embed it before saving.
 * An image that fails to load is left out rather than failing the whole import.
 */
export async function embedLinkedMedia(config: IdlessFuizConfig): Promise<IdlessFullFuizConfig> {
	return await mapIdlessSlidesMedia(config, async (media): Promise<Base64Media | undefined> => {
		if (!media) return undefined;
		if ('Base64' in media.Image) return { Image: { Base64: media.Image.Base64 } };
		if ('Url' in media.Image) {
			const { url, alt } = media.Image.Url;
			try {
				const response = await fetch(url);
				if (!response.ok) throw new Error(`HTTP ${response.status}`);
				const blob = await response.blob();
				const data =
					`data:${blob.type};base64,` + new Uint8Array(await blob.arrayBuffer()).toBase64();
				return { Image: { Base64: { data, alt } } };
			} catch (err) {
				console.error('Failed to load image', url, err);
				return undefined;
			}
		}
		return undefined;
	});
}

export async function shareAndCopyURL(config: IdlessFullFuizConfig) {
	const id = await (
		await fetch('/share', {
			method: 'PUT',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(config)
		})
	).json();
	navigator.clipboard.writeText(env.PUBLIC_PLAY_URL + '/share/' + id);
}

/**
 * Rebuilds a slide from just its body, dropping the editor-only ids that hang
 * off the slide and its answers. Used for the slide types whose answers carry
 * no ids of their own.
 */
function bodyOnly<T>(slide: GenericIdlessSlide<T> | GenericSlide<T>): GenericIdlessSlide<T> {
	const kind = getQuestionType(slide);
	return { [kind]: (slide as Record<QuestionType, unknown>)[kind] } as GenericIdlessSlide<T>;
}

export function removeIds<T>(config: GenericFuizConfig<T>): GenericIdlessFuizConfig<T> {
	return {
		title: config.title,
		slides: config.slides.map((slide) => {
			switch (true) {
				case 'MultipleChoice' in slide:
					return {
						MultipleChoice: {
							...slide.MultipleChoice,
							answers: slide.MultipleChoice.answers.map(({ content, correct }) => ({
								content,
								correct
							}))
						}
					};
				case 'Poll' in slide:
					return {
						Poll: {
							...slide.Poll,
							answers: slide.Poll.answers.map(({ content }) => content)
						}
					};
				case 'TypeAnswer' in slide:
					return {
						TypeAnswer: {
							...slide.TypeAnswer,
							answers: slide.TypeAnswer.answers.map(({ text }) => text)
						}
					};
				case 'Order' in slide:
					return {
						Order: {
							...slide.Order,
							answers: slide.Order.answers.map(({ text }) => text)
						}
					};
				default:
					// Slider, scale, pin, free text, brainstorm and info slides
					// have no id-bearing answers to strip.
					return bodyOnly(slide);
			}
		})
	};
}

export function addIds<T>(config: GenericIdlessFuizConfig<T>): GenericFuizConfig<T> {
	return {
		title: config.title,
		slides: config.slides.map((slide, id) => {
			switch (true) {
				case 'MultipleChoice' in slide:
					return {
						MultipleChoice: {
							...slide.MultipleChoice,
							answers: slide.MultipleChoice.answers.map(({ content, correct }, id) => ({
								content,
								correct,
								id
							}))
						},
						id
					};
				case 'Poll' in slide:
					return {
						Poll: {
							...slide.Poll,
							answers: slide.Poll.answers.map((content, id) => ({ content, id }))
						},
						id
					};
				case 'TypeAnswer' in slide:
					return {
						TypeAnswer: {
							...slide.TypeAnswer,
							answers: slide.TypeAnswer.answers.map((text, id) => ({
								text,
								id
							}))
						},
						id
					};
				case 'Order' in slide:
					return {
						Order: {
							...slide.Order,
							answers: slide.Order.answers.map((text, id) => ({
								text,
								id
							}))
						},
						id
					};
				default:
					return { ...bodyOnly(slide), id } as GenericSlide<T>;
			}
		})
	};
}

/**
 * Which local creation a game was launched from. The backend is never told, so this is
 * stashed alongside the watcher id and read back when the game ends, and it's what lets a
 * saved report link to the quiz that produced it, and it survives a mid-game reload.
 */
export type FuizOrigin = { uniqueId: string; versionId: number };

export function getFuizOrigin(code: string): FuizOrigin | undefined {
	const raw = localStorage.getItem(code + '_fuiz');
	if (!raw) return undefined;
	try {
		return JSON.parse(raw) as FuizOrigin;
	} catch {
		return undefined;
	}
}

async function playJsonString(config: string, origin?: FuizOrigin): Promise<undefined | string> {
	const res = await bring(env.PUBLIC_BACKEND_URL + '/add', {
		method: 'POST',
		mode: 'cors',
		headers: {
			'Content-Type': 'application/json'
		},
		body: config
	});

	if (res === undefined) return 'Inaccessible Server';
	if (!res.ok) return await res.text();

	const { game_id, watcher_id } = await res.json();

	localStorage.setItem(game_id + '_host', watcher_id);
	if (origin) {
		localStorage.setItem(game_id + '_fuiz', JSON.stringify(origin));
	}

	await goto(resolve(localizeHref('/host/' + game_id)));
}

class ImageUploadError extends Error {
	slideContext: GenericIdlessSlide<object | undefined> | undefined;
	slideIndex: number | undefined;

	constructor(message: string) {
		super(message);
		this.name = 'ImageUploadError';
		this.slideContext = undefined;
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
	if (!imageRes) return;

	const formData = new FormData();
	formData.append('image', await imageRes.blob());

	const res = await bring(env.PUBLIC_CORKBOARD_URL + '/upload', {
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
			Corkboard: { id, alt }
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
	const total = config.slides.filter((slide) => getBody(slide).media !== undefined).length;
	let done = 0;
	if (total > 0) onProgress({ phase: 'uploading', done, total });
	return await mapIdlessSlidesMedia(config, async (media) => {
		const backendMedia = await getBackendMedia(media);
		if (media) onProgress({ phase: 'uploading', done: ++done, total });
		return backendMedia;
	});
}

export async function playIdlessConfig(
	config: IdlessFullFuizConfig,
	options: FuizOptions,
	origin?: FuizOrigin,
	onProgress: (progress: StartProgress) => void = () => {}
): Promise<undefined | string> {
	let backendReadyConfig: IdlessFuizConfig;
	try {
		backendReadyConfig = await getBackendConfig(config, onProgress);
	} catch (error) {
		if (error instanceof ImageUploadError) {
			let imageIdentifier = 'image';
			if (error.slideIndex !== undefined) {
				imageIdentifier = imageIdentifier + ` at index ${error.slideIndex + 1}`;
			}
			if (error.slideContext !== undefined) {
				imageIdentifier = imageIdentifier + ` with title "${getTitle(error.slideContext)}"`;
			}
			return `Failed to upload ${imageIdentifier}: ${error.message}`;
		}
		return 'Failed to upload images: ' + (error as Error).message;
	}
	onProgress({ phase: 'creating' });
	try {
		return await playJsonString(
			JSON.stringify({
				config: backendReadyConfig,
				options
			}),
			origin
		);
	} catch {
		return 'Failed to start game';
	}
}

export async function playBackendReadyIdConfig(
	config: FuizConfig,
	options: FuizOptions,
	origin?: FuizOrigin
): Promise<undefined | string> {
	return await playJsonString(
		JSON.stringify({
			config: removeIds(config),
			options
		}),
		origin
	);
}

/**
 * Button palette. Numeric values are wrapped to the 8-slot answer-button palette;
 * named values ('secondary', 'tertiary', 'gitlab', 'ghost') target non-answer CTAs.
 * Token definitions live in `src/routes/+layout.svelte` under `.palette-*`.
 */
const PALETTE_SIZE = 8;

export type Palette = number | 'secondary' | 'tertiary' | 'gitlab' | 'slack' | 'ghost';

export function paletteClass(palette: Palette | undefined): string | undefined {
	if (palette === undefined) return undefined;
	if (typeof palette === 'number') return `palette-${palette % PALETTE_SIZE}`;
	return `palette-${palette}`;
}

export const medalColors = ['#C8A200', '#A0A0A0', '#B07D3B'] as const;
