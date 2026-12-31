import { francAll } from 'franc-min';

/** The languages it can tell apart that a quiz can be in, by the codes it uses for them */
const KNOWN: Record<string, string> = {
	amh: 'am',
	arb: 'ar',
	azj: 'az',
	bel: 'be',
	ben: 'bn',
	bos: 'bs',
	bul: 'bg',
	ces: 'cs',
	cmn: 'zh-cn',
	deu: 'de',
	ell: 'el',
	eng: 'en',
	fra: 'fr',
	guj: 'gu',
	hau: 'ha',
	heb: 'he',
	hin: 'hi',
	hrv: 'hr',
	hun: 'hu',
	ibo: 'ig',
	ind: 'id',
	ita: 'it',
	jav: 'jv',
	jpn: 'ja',
	kan: 'kn',
	kaz: 'kk',
	kor: 'ko',
	mal: 'ml',
	mar: 'mr',
	mya: 'my',
	nld: 'nl',
	npi: 'ne',
	pan: 'pa',
	pes: 'fa',
	pol: 'pl',
	por: 'pt',
	ron: 'ro',
	rus: 'ru',
	sin: 'si',
	spa: 'es',
	srp: 'sr',
	swe: 'sv',
	swh: 'sw',
	tam: 'ta',
	tel: 'te',
	tgl: 'fil',
	tha: 'th',
	tur: 'tr',
	ukr: 'uk',
	urd: 'ur',
	uzn: 'uz',
	vie: 'vi',
	yor: 'yo',
	zlm: 'ms',
	zul: 'zu'
};

/** Too alike in writing to say it is one and not the other */
const ALIKE = [
	['bs', 'hr', 'sr'],
	['da', 'no', 'sv'],
	['id', 'jv', 'ms'],
	['pt', 'pt-br', 'gl'],
	['zh-cn', 'zh-tw']
];

const alike = (a: string, b: string) =>
	a === b || ALIKE.some((group) => group.includes(a) && group.includes(b));

/** Fewer letters than this could be anything: names, sums, single words */
const MIN_LETTERS = 60;

/**
 * How far ahead of the next one a language has to be. Of 2230 quizzes in the library it then
 * says something about 754, and is wrong about 6.
 */
const MARGIN = 0.02;

/** The language these texts are in, or undefined when it isn't clear */
export function guessLanguage(texts: string[]): string | undefined {
	const text = texts.join('\n').slice(0, 5000);
	// A letter of Chinese or Japanese says as much as a word
	const letters = text.match(/\p{L}/gu)?.length ?? 0;
	const enough = /[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}]/u.test(text) ? 15 : MIN_LETTERS;
	if (letters < enough) return undefined;
	const [[first, score], next] = francAll(text);
	if (next && score - next[1] < MARGIN) return undefined;
	return KNOWN[first];
}

/** Whether a quiz marked as `chosen` is in fact in `guess` */
export function isOtherLanguage(chosen: string, guess: string | undefined): guess is string {
	if (guess === undefined || alike(chosen, guess)) return false;
	// One it doesn't know, such as Basque, it takes for another
	return ALIKE.flat().includes(chosen) || Object.values(KNOWN).includes(chosen);
}

/** The language to start with: that of the quiz when it is clear, otherwise that of the site */
export function startingLanguage(guess: string | undefined, site: string): string {
	return guess === undefined || alike(guess, site) ? site : guess;
}
