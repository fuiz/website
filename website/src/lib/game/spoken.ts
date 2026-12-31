/**
 * What a screen reader should say when the game moves on by itself. Whatever carries the
 * news on a screen is marked with `data-spoken`, and read from the page in order.
 */

/** What a voice pauses at, which a percent sign or a closing bracket alone isn't. */
const pause = /[.!?…:;,。．！？：；，、؟؛،]["'”’»)）\]]*$/;

/** Ends a phrase, so the voice pauses after it. */
function sentence(text: string): string {
	const words = text.trim();
	return words === '' || pause.test(words) ? words : `${words}.`;
}

/** The words in an element, with pictures by their descriptions. */
function wordsOf(node: Node): string {
	if (node.nodeType === 3) return node.nodeValue ?? '';
	if (node.nodeType !== 1) return '';
	const element = node as Element;
	if (element.getAttribute('aria-hidden') === 'true') return '';
	const tag = element.tagName.toLowerCase();
	if (tag === 'img') return element.getAttribute('alt') ?? '';
	if (element.getAttribute('role') === 'img') return element.getAttribute('aria-label') ?? '';
	if (tag === 'svg') return element.querySelector('title')?.textContent ?? '';
	const words = Array.from(element.childNodes, wordsOf).join(' ');
	// A list or a heading would otherwise run into what follows, as one long sentence
	return /^(li|p|h[1-6])$/.test(tag) ? sentence(words) : words;
}

/** Everything marked as news, leaving out screens on their way off and closed dialogs. */
export function spokenParts(root: Element): string[] {
	return Array.from(root.querySelectorAll('[data-spoken]'))
		.filter((element) => !element.closest('[inert], dialog:not([open])'))
		.map((element) => wordsOf(element).replace(/\s+/g, ' ').replaceAll(' :', ':').trim())
		.filter((part) => part !== '');
}

/** What is new since the last screen, so a question isn't read out again with its answers. */
export function news(before: string[], now: string[]): string {
	return now
		.filter((part, index) => !before.includes(part) && now.indexOf(part) === index)
		.map(sentence)
		.join(' ');
}
