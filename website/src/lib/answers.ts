import type { Media, TextOrMedia } from '$lib/types';

/** An answer as the screens show it: its words, or a picture that they describe */
export type ShownAnswer = { text: string; media?: Media | undefined };

/** What describes a picture, whichever way the picture itself is kept */
export function altOf(media: unknown): string {
	const image = (media as { Image?: Record<string, { alt?: unknown }> } | undefined)?.Image;
	const alt = Object.values(image ?? {})[0]?.alt;
	return typeof alt === 'string' ? alt : '';
}

/** The words of an answer, which for a picture are those that describe it */
export const answerText = <T>(content: TextOrMedia<T>): string =>
	content.Text ?? altOf(content.Media);

/** Whether nothing was given as an answer: a picture counts as something without any words. */
export const isBlank = <T>(content: TextOrMedia<T>): boolean =>
	content.Text !== undefined && !content.Text.trim();

/** The answer with other words, whether it is those or a picture */
export function withText(content: TextOrMedia, text: string): TextOrMedia {
	if (content.Media === undefined) return { Text: text };
	const [[kind, image]] = Object.entries(content.Media.Image);
	return { Media: { Image: { [kind]: { ...image, alt: text } } } as Media };
}

/** Where it is a picture that nobody described, it goes by its place, as in the server's recap */
export const shownAnswer = (content: TextOrMedia, index: number): ShownAnswer =>
	content.Media === undefined
		? { text: content.Text }
		: { text: altOf(content.Media).trim() || `#${index + 1}`, media: content.Media };
