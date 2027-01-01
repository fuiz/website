import {
	type Base64Media,
	type IdlessFuizConfig,
	type IdlessFullFuizConfig,
	mapIdlessSlidesMedia
} from '$lib/types';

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
