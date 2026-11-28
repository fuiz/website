/**
 * Where library images live: one blob per image instead of base64 inside the quiz,
 * so library pages stay small and images are cached by the browser and CDN.
 */

/** Quiz ids are UUIDs and image names are `<hash>.<ext>`, so neither may contain a slash or `..` */
const SAFE_ID = /^[A-Za-z0-9-]+$/;
const SAFE_FILE = /^[A-Za-z0-9_-]+\.[A-Za-z0-9]+$/;

export function isSafeLibraryId(id: string): boolean {
	return SAFE_ID.test(id);
}

export function isSafeLibraryFile(file: string): boolean {
	return SAFE_FILE.test(file);
}

export function libraryImagePrefix(fuizId: string): string {
	return `library/${fuizId}/`;
}

export function libraryImageKey(fuizId: string, file: string): string {
	return libraryImagePrefix(fuizId) + file;
}

/** `version` changes whenever the quiz is re-synced, so the URL can be cached forever */
export function libraryImageUrl(fuizId: string, file: string, version: string | null): string {
	const query = version ? `?v=${encodeURIComponent(version)}` : '';
	return `/api/library/image/${fuizId}/${file}${query}`;
}

/**
 * Name of a thumbnail made for a fuiz, stored next to its images. No image
 * a quiz references can have it: those are named after their content hash.
 */
export function libraryThumbnailFile(extension: string): string {
	return `_thumbnail.${extension}`;
}

/** Long-lived when the URL carries a version, short otherwise */
export function libraryImageCacheControl(versioned: boolean): string {
	return versioned ? 'public, max-age=31536000, immutable' : 'public, max-age=3600';
}
