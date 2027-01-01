import { env } from '$env/dynamic/public';
import { copyText } from '$lib/browser/copyText';
import { MAX_SHARED_BYTES } from '$lib/limits';
import { readImage, shrinkImage } from '$lib/media/convertImage';
import { type IdlessFullFuizConfig, mapIdlessSlidesMedia } from '$lib/types';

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
