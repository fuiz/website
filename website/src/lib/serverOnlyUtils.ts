import { env } from '$env/dynamic/private';
import { imagesUrl } from './addresses';
import { libraryImageUrl } from './libraryImages';
import type { PublishedFuiz, PublishedFuizDB } from './types';
import { bring } from './util';

export function dataURIToBlob(dataURI: string): Blob {
	const [info, data] = dataURI.split(',');

	const mimeString = info.split(';')[0].split(':')[1];

	return new Blob([Uint8Array.fromBase64(data)], {
		type: mimeString
	});
}

/** Images up to this size are their own thumbnail: smaller than what Corkboard would make */
const THUMBNAIL_AS_IS_BYTES = 200 * 1024;
const THUMBNAIL_AS_IS_TYPES = new Set(['image/webp', 'image/avif', 'image/jpeg', 'image/png']);

/** One server may not reach another where everyone else does. Then it is told where. */
const thumbnailer = () =>
	env.CORKBOARD_URL ? env.CORKBOARD_URL + '/thumbnail' : imagesUrl('/thumbnail');

/**
 * The thumbnail for a quiz whose first image is `image`: the image itself when
 * it is small enough, otherwise a small version made by Corkboard.
 */
export async function getThumbnail(
	image: { blob: Blob; alt: string; file: string } | undefined
): Promise<
	| { file: string; alt: string; bytes?: undefined }
	| { file?: undefined; alt: string; bytes: Uint8Array; contentType: string }
	| undefined
> {
	if (!image) return undefined;

	if (image.blob.size <= THUMBNAIL_AS_IS_BYTES && THUMBNAIL_AS_IS_TYPES.has(image.blob.type)) {
		return { file: image.file, alt: image.alt };
	}

	const formData = new FormData();
	// Corkboard only accepts file parts; Bun doesn't name a blob part unless asked
	formData.append('image', image.blob, 'image');

	const thumbnail = await bring(thumbnailer(), {
		method: 'POST',
		body: formData
	});

	if (!thumbnail?.ok) return undefined;

	const bytes = await thumbnail.bytes();
	return { alt: image.alt, bytes, contentType: thumbnailContentType(bytes) };
}

/** Corkboard returns small AVIF images as their own thumbnails, and PNG thumbnails otherwise */
export function thumbnailContentType(bytes: Uint8Array): string {
	const isPng = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
	return isPng ? 'image/png' : 'image/avif';
}

export function fixPublish(p: PublishedFuizDB): PublishedFuiz {
	return {
		...p,
		// A URL rather than inline data, so listing pages stay small and thumbnails get cached
		thumbnail: p.thumbnail_file ? libraryImageUrl(p.id, p.thumbnail_file, p.git_commit_sha) : null,
		subjects: p.subjects ? JSON.parse(p.subjects) : [],
		grades: p.grades ? JSON.parse(p.grades) : [],
		published_at: new Date(p.published_at),
		generated: p.generated === 1
	};
}
