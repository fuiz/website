import type { Palette } from '$lib/clientOnly';

/** The answer colours, without the black that reads as no colour at all. */
const TEAM_COLOURS = 7;

/** A team's colour. It comes from the name, so every phone on the team agrees on it. */
export function teamPalette(teamName: string): Palette {
	let hash = 0;
	for (const character of teamName) {
		hash = (hash * 31 + (character.codePointAt(0) ?? 0)) % 1_000_003;
	}
	return (hash % TEAM_COLOURS) as Palette;
}
