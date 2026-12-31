// Curated list of ~90 content languages (BCP 47 codes).
// Decoupled from the app's UI locales: a quiz can be authored in any language,
// regardless of which language the platform UI itself is offered in.
export const CONTENT_LANGUAGES = [
	'af',
	'am',
	'ar',
	'az',
	'be',
	'bg',
	'bn',
	'bs',
	'ca',
	'cs',
	'cy',
	'da',
	'de',
	'el',
	'en',
	'eo',
	'es',
	'et',
	'eu',
	'fa',
	'fi',
	'fil',
	'fo',
	'fr',
	'fy',
	'ga',
	'gd',
	'gl',
	'gu',
	'ha',
	'haw',
	'he',
	'hi',
	'hr',
	'hu',
	'hy',
	'id',
	'ig',
	'is',
	'it',
	'ja',
	'jv',
	'ka',
	'kk',
	'km',
	'kn',
	'ko',
	'ku',
	'ky',
	'la',
	'lb',
	'lo',
	'lt',
	'lv',
	'mg',
	'mi',
	'mk',
	'ml',
	'mn',
	'mr',
	'ms',
	'mt',
	'my',
	'ne',
	'nl',
	'no',
	'pa',
	'pl',
	'ps',
	'pt',
	'pt-br',
	'qu',
	'ro',
	'ru',
	'si',
	'sk',
	'sl',
	'sq',
	'sr',
	'sv',
	'sw',
	'ta',
	'te',
	'tg',
	'th',
	'tk',
	'tr',
	'uk',
	'ur',
	'uz',
	'vi',
	'xh',
	'yi',
	'yo',
	'zh-cn',
	'zh-tw',
	'zu'
] as const;

/**
 * What these languages call themselves. Browsers leave out names of languages with fewer
 * speakers and quietly answer in English instead, or shorten a name to that of the country.
 */
const NATIVE_NAMES: Partial<Record<string, string>> = {
	be: 'беларуская',
	cy: 'Cymraeg',
	eo: 'Esperanto',
	eu: 'euskara',
	fo: 'føroyskt',
	fy: 'Frysk',
	ga: 'Gaeilge',
	gd: 'Gàidhlig',
	gl: 'galego',
	ha: 'Hausa',
	haw: 'ʻŌlelo Hawaiʻi',
	hy: 'հայերեն',
	id: 'Bahasa Indonesia',
	ig: 'Igbo',
	is: 'íslenska',
	jv: 'Jawa',
	ka: 'ქართული',
	km: 'ខ្មែរ',
	ku: 'kurdî',
	ky: 'кыргызча',
	la: 'Latina',
	lb: 'Lëtzebuergesch',
	lo: 'ລາວ',
	mg: 'Malagasy',
	mi: 'Māori',
	mk: 'македонски',
	mn: 'монгол',
	ms: 'Bahasa Melayu',
	mt: 'Malti',
	my: 'မြန်မာ',
	ne: 'नेपाली',
	ps: 'پښتو',
	qu: 'Runasimi',
	si: 'සිංහල',
	sq: 'shqip',
	tg: 'тоҷикӣ',
	tk: 'türkmen',
	xh: 'isiXhosa',
	yi: 'ייִדיש',
	yo: 'Yorùbá',
	// These two name the script, which is what readers choose by, rather than a country
	'zh-cn': '简体中文',
	'zh-tw': '繁體中文',
	zu: 'isiZulu'
};

export function nativeLanguageName(code: string): string {
	const known = NATIVE_NAMES[code];
	if (known) return known;
	try {
		return new Intl.DisplayNames([code], { type: 'language' }).of(code) ?? code;
	} catch {
		return code;
	}
}

/** As above, these two go by their script: "Simplified Chinese", not "Chinese (China)" */
const SCRIPTS: Partial<Record<string, string>> = { 'zh-cn': 'zh-Hans', 'zh-tw': 'zh-Hant' };

export function localizedLanguageName(code: string, uiLocale: string): string {
	try {
		const tag = SCRIPTS[code] ?? code;
		const names = new Intl.DisplayNames([uiLocale], { type: 'language' });
		const name = names.of(tag);
		// Chrome has no names in Azerbaijani (it gives the code) or Basque (it gives English ones)
		const speaksIt = names.resolvedOptions().locale.split('-')[0] === uiLocale.split('-')[0];
		return name && name !== tag && speaksIt ? name : nativeLanguageName(code);
	} catch {
		return code;
	}
}

/** Lower case and without accents, as names are often typed on a phone: "francais" */
const plain = (text: string) =>
	text
		.normalize('NFD')
		.replace(/\p{Mn}/gu, '')
		.toLowerCase()
		.trim();

/** Whether what was typed finds a language: by its code, its own name or its name in the site language */
export function matchesLanguage(typed: string, code: string, uiLocale: string): boolean {
	const query = plain(typed);
	return (
		code.toLowerCase().includes(query) ||
		plain(localizedLanguageName(code, uiLocale)).includes(query) ||
		plain(nativeLanguageName(code)).includes(query)
	);
}
