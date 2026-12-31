import * as m from '$lib/paraglide/messages.js';

/** What of the browser tells how it treats what a site saves in it. */
export type Browser = {
	vendor: string;
	/** Since Safari 18, as the longer time is */
	hasViewTransitions: boolean;
	isApp: boolean;
};

function thisBrowser(): Browser {
	return {
		vendor: navigator.vendor,
		hasViewTransitions: 'startViewTransition' in document,
		isApp: isApp()
	};
}

/** Whether this is Fuiz as an app, from the home screen, dock or desktop */
export const isApp = (): boolean =>
	matchMedia('(display-mode: standalone)').matches ||
	('standalone' in navigator && navigator.standalone === true);

/** Safari, and every browser on an iPhone or iPad, as those are Safari underneath */
const isSafari = ({ vendor }: Browser) => vendor.startsWith('Apple');

/**
 * After how many days without using Fuiz the browser may delete all it saved. Safari does so
 * after 30 days on which it was used itself, and before Safari 18 after 7. It keeps what an app
 * on the home screen saved. The others only delete when the device is full.
 */
export function daysKept(browser: Browser): number | undefined {
	if (!isSafari(browser) || browser.isApp) return undefined;
	return browser.hasViewTransitions ? 30 : 7;
}

/** Whether this is Fuiz as an app with quizzes of its own, apart from those in the browser. */
export const isSeparateApp = (browser: Browser) => isSafari(browser) && browser.isApp;

/** Where the help says how to install Fuiz, for Safari, which has no button of its own for it. */
export function howToInstall(browser = thisBrowser()): `/help/app#${string}` | undefined {
	if (!isSafari(browser) || browser.isApp) return undefined;
	// An iPad says that it is a Mac, but no Mac is touched
	return navigator.maxTouchPoints > 1
		? '/help/app#add-fuiz-to-an-iphone-or-ipad'
		: '/help/app#add-fuiz-to-a-mac';
}

/** Where quizzes without a backup are, and what can happen to them there. */
export function onlyHere(browser = thisBrowser()): {
	title: string;
	detail: string;
	/** Whether it is more than what holds for any browser */
	matters: boolean;
	/** Whether the browser deletes them by itself, which the help explains */
	canBeDeleted: boolean;
} {
	if (isSeparateApp(browser)) {
		return {
			title: m.saved_in_app(),
			detail: m.saved_in_app_detail(),
			matters: true,
			canBeDeleted: false
		};
	}
	const days = daysKept(browser);
	return {
		title: m.saved_in_browser(),
		detail: days ? m.saved_in_browser_for({ days }) : m.saved_in_browser_detail(),
		matters: days !== undefined,
		canBeDeleted: days !== undefined
	};
}

/**
 * Asks Chrome and Edge not to delete the quizzes when the device is full. They decide by
 * themselves. Firefox would ask the visitor, and Safari only agrees where it keeps them anyway.
 */
export async function askToKeep(): Promise<void> {
	if (!navigator.vendor.startsWith('Google') || !navigator.storage?.persist) return;
	try {
		if (!(await navigator.storage.persisted())) await navigator.storage.persist();
	} catch (error) {
		console.error('Failed to ask for the quizzes to be kept', error);
	}
}
