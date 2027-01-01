import type { Publishing } from '$lib/client';
import { stringifyToml, urlifyBase64, urlifyImage } from '$lib/quiz/writeFuiz';
import type { Base64Media, IdlessFullFuizConfig, OnlineFuizMetadata } from '$lib/types';

/** What the form has, and the quiz */
export type QuizToPublish = Pick<
	OnlineFuizMetadata,
	'author' | 'language' | 'subjects' | 'grades'
> & {
	/** null for no picture. Without it the first one in the quiz is the cover. */
	cover?: Base64Media | null;
	config: IdlessFullFuizConfig;
};

export type PublishingStep = Extract<Publishing, string>;

/** The server's reason for not starting */
export class Refused extends Error {}

/** The quiz as the library keeps it: a file that says it all, with the pictures next to it */
export function filesOf({ cover, config, ...about }: QuizToPublish) {
	const [withoutPictures, pictures] = urlifyBase64(config);
	const picked = cover && { alt: cover.Image.Base64.alt, ...urlifyImage(cover.Image.Base64) };
	if (picked) pictures.push(picked);
	return {
		config: stringifyToml({
			...about,
			...(picked ? { cover: { url: picked.name, alt: picked.alt } } : {}),
			...(cover === null ? { cover: false } : {}),
			config: withoutPictures
		}),
		files: Object.fromEntries(pictures.map(({ name, base64 }) => [name, base64]))
	};
}

/** Each line that comes in, once all of it has */
async function* linesOf(body: ReadableStream<Uint8Array<ArrayBuffer>>): AsyncGenerator<string> {
	const reader = body.pipeThrough(new TextDecoderStream()).getReader();
	let rest = '';
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		const lines = (rest + value).split('\n');
		rest = lines.pop() ?? '';
		yield* lines;
	}
	if (rest) yield rest;
}

/** Sends a quiz to be taken into the library, and gives where to follow it. */
export async function sendQuiz(
	quiz: QuizToPublish,
	onStep: (step: PublishingStep) => void
): Promise<string> {
	const response = await fetch('/api/library/publish', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(filesOf(quiz))
	});
	if (!response.ok || !response.body) {
		const refusal: { error?: string } = await response.json().catch(() => ({}));
		throw new Refused(refusal.error);
	}
	for await (const line of linesOf(response.body)) {
		const step: Publishing = JSON.parse(line);
		if (typeof step === 'object') return step.done;
		if (step === 'failed') break;
		onStep(step);
	}
	throw new Error('The quiz was not published');
}
