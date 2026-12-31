import * as m from '$lib/paraglide/messages.js';
import { getLocale } from '$lib/paraglide/runtime';

/** Renders a duration option; `null` is the host-paced "no timer" choice. */
export function timeMap(value: number | null): string {
	if (value === null) return m.no_limit();
	const seconds = value / 1000;
	const unit = seconds >= 60 && seconds % 60 === 0 ? 'minute' : 'second';
	return new Intl.NumberFormat(getLocale(), {
		style: 'unit',
		unit,
		unitDisplay: unit === 'minute' ? 'short' : 'narrow'
	}).format(unit === 'minute' ? seconds / 60 : seconds);
}

/** Renders a points option, naming the values authors pick most. */
export function pointsMap(value: number): string {
	if (value === 0) return m.none();
	if (value === 500) return m.half();
	if (value === 1000) return m.regular();
	if (value === 2000) return m.double();
	return String(value);
}

/** Renders a plain count option, e.g. how many entries a player may submit. */
export function countMap(value: number): string {
	return String(value);
}
