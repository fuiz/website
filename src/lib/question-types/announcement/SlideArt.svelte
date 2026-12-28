<script lang="ts" module>
	import art from './slideArt.json';

	export type SlideArtName = keyof typeof art;

	type Part = {
		d: string;
		/** An answer colour, or `quiet` for a part that isn't the point. */
		colour: number | string;
		/** Where the part sits, from the middle of the 24-unit box. */
		at: number[];
		/** What is drawn on the part. */
		marks?: string;
	};
</script>

<script lang="ts">
	import { flyIn, flyOut } from '$lib/animation/flyAway';

	// A slide type's splash drawing: the picker's icon, in colour and in depth. Both come from
	// `scripts/symbols/draw.py`, so change the drawing there.
	let { name }: { name: SlideArtName } = $props();

	let parts: Part[] = $derived(art[name]);

	/** Every part comes in from the side it sits on. */
	function from({ at: [x, y] }: Part) {
		return { x: x * 7, y: y * 6 || -40, rotate: x * 1.5 };
	}
</script>

<svg viewBox="0 0 24 24.8" aria-hidden="true">
	{#each parts as part, i (i)}
		<g
			class={part.colour === 'quiet' ? 'quiet' : `palette-${part.colour}`}
			in:flyIn|global={{ ...from(part), duration: 460, delay: i * 60 }}
			out:flyOut|global={{ ...from(part), duration: 420, delay: i * 35 }}
		>
			<path class="deep" d={part.d} />
			<path class="face" d={part.d} />
			{#if part.marks}
				<path class="marks" d={part.marks} />
			{/if}
		</g>
	{/each}
</svg>

<style>
	svg {
		width: 12em;
		height: auto;
		overflow: visible;
	}

	g {
		transform-box: fill-box;
		transform-origin: center;
	}

	path {
		fill-rule: evenodd;
	}

	/* The same edge every button in the game stands on. */
	.deep {
		fill: var(--btn-deep);
		translate: 0 0.7px;
	}

	.face {
		fill: var(--btn-bg);
	}

	.marks {
		fill: #ffffff;
	}

	.quiet {
		--btn-bg: color-mix(in srgb, var(--on-surface) 22%, var(--surface));
		--btn-deep: color-mix(in srgb, var(--on-surface) 40%, var(--surface));
	}

	.quiet .marks {
		fill: var(--on-surface);
	}
</style>
