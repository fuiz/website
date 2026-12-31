import { MediaQuery } from 'svelte/reactivity';
import { browser } from '$app/environment';
import { remembered } from '$lib/remembered';

export type Theme = 'dark' | 'light';

const prefersDark = new MediaQuery('(prefers-color-scheme: dark)', false);

function devicePreference(): Theme {
	return prefersDark.current ? 'dark' : 'light';
}

function storedOverride(): Theme | undefined {
	const stored = remembered.get('theme');
	return stored === 'dark' || stored === 'light' ? stored : undefined;
}

/**
 * Set only while the user wants something other than what their device asks for.
 * `undefined` means "follow the device": no `data-theme` attribute, so the
 * `prefers-color-scheme` rules apply and keep tracking the device on their own.
 */
let override = $state<Theme | undefined>(undefined);

/** The page's background in each theme, for the phone browser's own bars. */
const barColors = { light: '#fffbf5', dark: '#23212a' };

/** Has everything take on new colours at once, whatever transition it has of its own. */
function atOnce() {
	const root = document.documentElement;
	root.setAttribute('data-switching', '');
	requestAnimationFrame(() => requestAnimationFrame(() => root.removeAttribute('data-switching')));
}

function show() {
	atOnce();
	if (override === undefined) {
		document.documentElement.removeAttribute('data-theme');
	} else {
		document.documentElement.setAttribute('data-theme', override);
	}
	for (const bar of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
		bar.content = barColors[override ?? (bar.media.includes('dark') ? 'dark' : 'light')];
	}
}

function apply() {
	if (override === undefined) {
		remembered.forget('theme');
	} else {
		remembered.set('theme', override);
	}
	show();
}

if (browser) {
	const stored = storedOverride();
	// A stored choice matching the device is indistinguishable from following it,
	// and would pin the theme if the device preference changed later.
	override = stored === devicePreference() ? undefined : stored;
	apply();

	// Heard before the page is drawn in the device's new colours
	matchMedia('(prefers-color-scheme: dark)').addEventListener('change', atOnce);

	// Changed in another tab
	window.addEventListener('storage', ({ key }) => {
		if (key !== 'theme' && key !== null) return;
		override = storedOverride();
		show();
	});
}

export const theme = {
	get current(): Theme {
		return override ?? devicePreference();
	},
	set current(next: Theme) {
		override = next === devicePreference() ? undefined : next;
		apply();
	}
};
