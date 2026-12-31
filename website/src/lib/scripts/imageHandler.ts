/**
 * Image handling utilities for Git sync
 */

import { extensionToMimeType } from '$lib';
import type { BaseBlobStorage } from '$lib/blob/base';
import type { BaseGitClient } from '$lib/git/base';
import { isSafeLibraryFile, libraryImageKey, libraryImageUrl } from '$lib/libraryImages';
import {
	getMedia,
	type IdlessLocalReferenceFuizConfig,
	type LibraryCover,
	mapIdlessSlidesMedia,
	type UrlMedia
} from '$lib/types';

export type StoredLibraryMedia = {
	/** The config, with each image pointing at its stored copy */
	config: IdlessLocalReferenceFuizConfig;
	/** Blob keys of every stored image, to clean up ones that are no longer used */
	keys: Set<string>;
	/** The cover image, or else the first slide image (unless the cover is none), for the thumbnail */
	firstImage: { blob: Blob; alt: string; file: string } | undefined;
};

/** Where a fuiz's files are read from: the Git provider, or a local checkout */
export type FileSource = Pick<BaseGitClient, 'getFileContent'>;

/**
 * The copy of an image stored by an earlier sync, if its name proves it is still the right one:
 * generated fuizzes name images by the SHA-1 of their contents. Others may have changed under
 * the same name, and are read from Git again.
 */
async function storedImage(
	bucket: BaseBlobStorage,
	key: string,
	file: string
): Promise<Uint8Array<ArrayBuffer> | undefined> {
	const name = file.split('.')[0];
	if (!/^[0-9a-f]{40}$/.test(name)) return undefined;
	const stored = await bucket.getBinary(key);
	if (!stored) return undefined;
	const bytes = new Uint8Array(
		await new Response(stored.body as ReadableStream<Uint8Array<ArrayBuffer>>).arrayBuffer()
	);
	const hash = new Uint8Array(await crypto.subtle.digest('SHA-1', bytes));
	const hex = Array.from(hash, (b) => b.toString(16).padStart(2, '0')).join('');
	return hex === name ? bytes : undefined;
}

/**
 * Copy every image a fuiz references from Git into blob storage, and point the
 * slides at those copies. Images that can't be found or have an unknown type are
 * dropped from their slide.
 */
export async function storeMediaFromGit(
	config: IdlessLocalReferenceFuizConfig,
	client: FileSource,
	bucket: BaseBlobStorage,
	fuizId: string,
	/** The fuiz directory in Git */
	directory: string,
	ref: string,
	version: string | null,
	/** The chosen cover; false for no picture, so no slide image stands in */
	cover?: LibraryCover | false
): Promise<StoredLibraryMedia> {
	// Slides can share an image; download and store each file once
	const stored = new Map<string, Promise<{ bytes: Uint8Array; mimeType: string } | undefined>>();

	const store = (file: string) => {
		let pending = stored.get(file);
		if (!pending) {
			pending = (async () => {
				const extension = file.split('.').pop() ?? '';
				const mimeType = extensionToMimeType(extension);
				if (!mimeType) {
					console.error('Unsupported file extension for image:', file);
					return undefined;
				}
				const key = libraryImageKey(fuizId, file);
				const kept = await storedImage(bucket, key, file);
				if (kept) return { bytes: kept, mimeType };
				const bytes = await client.getFileContent(`${directory}/${file}`, ref);
				if (bytes === null) {
					console.error('Failed to download image from Git:', `${directory}/${file}`);
					return undefined;
				}
				await bucket.putBinary(key, bytes, mimeType);
				return { bytes, mimeType };
			})();
			stored.set(file, pending);
		}
		return pending;
	};

	const newConfig = await mapIdlessSlidesMedia(
		config,
		async (media): Promise<UrlMedia | undefined> => {
			if (!media) return undefined;
			const file = media.Image.Url.url;
			// Only relative image filenames from the quiz's own directory
			if (!isSafeLibraryFile(file)) return undefined;
			if (!(await store(file))) return undefined;
			return {
				Image: { Url: { url: libraryImageUrl(fuizId, file, version), alt: media.Image.Url.alt } }
			};
		}
	);

	const keys = new Set<string>();
	for (const [file, pending] of stored) {
		if (await pending) keys.add(libraryImageKey(fuizId, file));
	}

	const asImage = (image: { bytes: Uint8Array; mimeType: string }, alt: string, file: string) => ({
		blob: new Blob([image.bytes as Uint8Array<ArrayBuffer>], { type: image.mimeType }),
		alt,
		file
	});

	let firstImage: StoredLibraryMedia['firstImage'];
	const coverImage = cover && isSafeLibraryFile(cover.url) ? await store(cover.url) : undefined;
	if (cover && coverImage) {
		firstImage = asImage(coverImage, cover.alt, cover.url);
	} else if (cover !== false) {
		for (const slide of config.slides) {
			const media = getMedia(slide);
			if (!media) continue;
			const file = media.Image.Url.url;
			const image = stored.has(file) ? await stored.get(file) : undefined;
			if (image) {
				firstImage = asImage(image, media.Image.Url.alt, file);
				break;
			}
		}
	}

	return { config: newConfig, keys, firstImage };
}
