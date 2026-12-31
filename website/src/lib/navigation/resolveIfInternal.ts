import { resolve } from '$app/paths';

/** Whether a link goes to another website, rather than a page here or an email address. */
export function isWebsite(href: string): boolean {
	return href.startsWith('http');
}

function isExternal(href: string): boolean {
	return isWebsite(href) || href.startsWith('mailto:') || href.startsWith('tel:');
}

export function resolveIfInternal(href: string): string {
	return isExternal(href) || href.startsWith('#') ? href : resolve(href);
}
