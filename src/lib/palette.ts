/**
 * Button palette. Numeric values are wrapped to the 8-slot answer-button palette;
 * named values ('secondary', 'tertiary', 'gitlab', 'ghost') target non-answer CTAs.
 * Token definitions live in `src/routes/+layout.svelte` under `.palette-*`.
 */
const PALETTE_SIZE = 8;

export type Palette = number | 'secondary' | 'tertiary' | 'gitlab' | 'slack' | 'ghost';

export function paletteClass(palette: Palette | undefined): string | undefined {
	if (palette === undefined) return undefined;
	if (typeof palette === 'number') return `palette-${palette % PALETTE_SIZE}`;
	return `palette-${palette}`;
}

export const medalColors = ['#C8A200', '#A0A0A0', '#B07D3B'] as const;
