import { env } from '$env/dynamic/public';
import { libraryThumbnailUrl } from './libraryImages';
import type { PublishedFuiz, PublishedFuizDB } from './types';
import { bring } from './util';

export function dataURIToBlob(dataURI: string): Blob {
	const [info, data] = dataURI.split(',');

	const mimeString = info.split(';')[0].split(':')[1];

	return new Blob([Uint8Array.fromBase64(data)], {
		type: mimeString
	});
}

/** Ask Corkboard for a small thumbnail of a quiz's first image */
export async function getThumbnail(
	image: { blob: Blob; alt: string } | undefined
): Promise<{ thumbnail: ArrayBuffer; thumbnailAlt: string } | undefined> {
	if (!image) return undefined;

	const formData = new FormData();
	// Corkboard only accepts file parts; Bun doesn't name a blob part unless asked
	formData.append('image', image.blob, 'image');

	const thumbnail = await bring(env.PUBLIC_CORKBOARD_URL + '/thumbnail', {
		method: 'POST',
		body: formData
	});

	if (!thumbnail?.ok) return undefined;

	return { thumbnail: await thumbnail.arrayBuffer(), thumbnailAlt: image.alt };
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
		thumbnail: p.thumbnail ? libraryThumbnailUrl(p.id, p.git_commit_sha) : null,
		subjects: p.subjects ? JSON.parse(p.subjects) : [],
		grades: p.grades ? JSON.parse(p.grades) : [],
		published_at: new Date(p.published_at)
	};
}
