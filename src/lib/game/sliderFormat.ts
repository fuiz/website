import { getLocale } from '$lib/paraglide/runtime';
import type { SliderRange } from '$lib/types';

/** How many decimals a number is written with, leaving out the noise of floats. */
function decimalsOf(value: number): number {
	return (
		value
			.toFixed(6)
			.replace(/\.?0+$/, '')
			.split('.')[1]?.length ?? 0
	);
}

/**
 * How many decimals a slider's stops need, taken from its step and from where
 * it starts: a slider of tenths should read "3.4", not "3.4000000000000004", and
 * whole steps from 0.5 stop at 1.5, not at 2.
 */
function decimalsFor(range: SliderRange): number {
	return Math.max(decimalsOf(range.step), decimalsOf(range.min));
}

/** An average guess, no finer than the slider itself. */
export function roundToStep(value: number, range: SliderRange): number {
	return Number(value.toFixed(decimalsFor(range)));
}

/** Whether a guess scores, with the same sliver of a step the server allows for rounding. */
export function isWithinTolerance(
	value: number,
	correct: number,
	tolerance: number,
	range: SliderRange
): boolean {
	return Math.abs(value - correct) <= tolerance + range.step * 1e-6;
}

/**
 * Snaps a value onto `range`'s step grid, the way a native range input would,
 * without the float noise that stepping by tenths leaves behind.
 */
export function snapSliderValue(value: number, range: SliderRange): number {
	const clamped = Math.max(range.min, Math.min(range.max, value));
	if (range.step <= 0) return clamped;
	let snapped = range.min + Math.round((clamped - range.min) / range.step) * range.step;
	// A max that isn't on the grid can't be reached; stop on the last step before it.
	// 3 * 0.1 is a hair over 0.3, though, and does reach it.
	if (snapped > range.max + range.step * 1e-6) snapped -= range.step;
	return Number(snapped.toFixed(decimalsFor(range)));
}

/**
 * Keeps a value in one piece within text of either direction: in Arabic, "-40 km" would
 * otherwise come out as "km 40-". The characters are invisible: the whole follows the
 * unit's direction, and the number always runs left to right.
 */
const isolate = (number: string, rest: string) => `\u2068\u2066${number}\u2069${rest}\u2069`;

/** Formats a value on `range`, appending the slide's unit when it has one. */
export function formatSliderValue(
	value: number,
	range: SliderRange,
	unit?: string | undefined
): string {
	// A tolerance or the right answer can be finer than the steps, and has to say so.
	const digits = Math.max(decimalsFor(range), decimalsOf(value));
	// Zeros are only told apart in groups from five digits on; a year stays in one piece.
	const rounded = (Number(value.toFixed(digits)) + 0).toLocaleString(getLocale(), {
		minimumFractionDigits: digits,
		maximumFractionDigits: digits,
		useGrouping: Math.abs(value) >= 10_000,
		numberingSystem: 'latn'
	});
	if (!unit) return isolate(rounded, '');
	// "20 km" but "20%" and "20°C": a unit in letters needs a space to be told from the number.
	return /^\p{L}/u.test(unit) ? isolate(rounded, `\u00a0${unit}`) : isolate(rounded, unit);
}
