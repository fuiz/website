import { getLocale } from '$lib/paraglide/runtime';
import { formatNumber } from './numbers';

/** A share from 0 to 1 as a whole percentage, with the sign where the language puts it. */
export const formatPercent = (share: number): string =>
	// Basque has the sign in front, which Chrome doesn't know
	getLocale() === 'eu'
		? `%\u00a0${formatNumber(share * 100, { maximumFractionDigits: 0 })}`
		: formatNumber(share, { style: 'percent', maximumFractionDigits: 0 });
