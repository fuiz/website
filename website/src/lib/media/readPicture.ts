import objectHash from 'object-hash';
import { limits } from '$lib/limits';
import * as m from '$lib/paraglide/messages.js';
import type { Media } from '$lib/types';
import { prepareImage, readImage } from './convertImage';

/** Which kinds of picture to offer when choosing a file */
export const PICTURE_TYPES =
	'image/png, image/jpeg, image/gif, image/webp, image/avif, image/svg+xml';

/** A file, also one still on its way, made into a picture for a quiz, or what to say about why it can't be */
export async function readPicture(
	coming: Blob | Promise<Blob>,
	alt = ''
): Promise<{ media: Media } | { error: string }> {
	try {
		const file = await Promise.resolve(coming).catch(() => undefined);
		if (!file) return { error: m.download_failed() };
		const prepared = await prepareImage(file);
		if ('unsupported' in prepared) {
			return { error: m.image_format_unsupported({ format: prepared.unsupported }) };
		}
		// A photo is small by now, but a moving picture stays as it is
		if (prepared.file.size > limits.fuiz.maxImageSize) {
			return { error: m.image_too_large({ size: limits.fuiz.maxImageSize / 1e6 }) };
		}
		const data = await readImage(prepared.file);
		if (data === undefined) return { error: m.not_an_image() };
		return { media: { Image: { Base64: { data, alt, hash: objectHash(data) } } } };
	} catch (error) {
		console.error('Failed to read a picture', error);
		return { error: m.not_an_image() };
	}
}

/**
 * A picture that was pasted. Text copied from Word or Excel brings a picture of itself along,
 * which isn't meant. A picture copied as a file has text too, its name, but no formatting.
 */
export function pastedPicture({ clipboardData }: ClipboardEvent): File | undefined {
	const { files, types } = clipboardData ?? {};
	if (types?.includes('text/plain') && types.includes('text/html')) return undefined;
	return [...(files ?? [])].find(({ type }) => type.startsWith('image/'));
}
