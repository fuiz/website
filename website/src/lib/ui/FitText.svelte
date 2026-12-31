<script module lang="ts">
	import { mayHaveMarks, plainText } from '$lib/text/markup';
	import { letters, longestWord } from './textWidth';

	export type FitMetrics = { length: number; longestWord: number };

	export { longestWord };

	/**
	 * Size metrics for a set of texts that should share one font size: the longest text and the
	 * longest unbreakable word across all of them.
	 */
	export function fitMetrics(texts: string[]): FitMetrics {
		const sizes = texts.map(sizeOf);
		return {
			length: Math.max(1, ...sizes.map(({ length }) => length)),
			longestWord: Math.max(1, ...sizes.map((size) => size.longestWord))
		};
	}

	/** The widest a line of code can make the text small for. Longer ones are broken. */
	const LONGEST_LINE = 48;

	function sizeOf(text: string): FitMetrics {
		const plain = plainText(text);
		if (!mayHaveMarks(text) || !plain.includes('\n')) {
			return { length: letters(plain), longestWord: longestWord(plain) };
		}
		// Lines of code stay as they are, so each needs the room of the widest
		const lines = plain.split('\n').map(letters);
		const widest = Math.min(LONGEST_LINE, Math.max(...lines));
		const rows = lines.reduce((sum, line) => sum + Math.max(1, Math.ceil(line / widest)), 1);
		return { length: rows * widest * 0.8, longestWord: widest };
	}
</script>

<script lang="ts">
	import Formatted from '$lib/text/Formatted.svelte';

	let {
		text,
		metrics = undefined,
		contained = true,
		literal = false
	}: {
		text: string;
		metrics?: FitMetrics;
		/**
		 * Fill the parent and fit to it (the default). When false, the text keeps its natural
		 * height and fits to a budget set by `--fit-width` and `--fit-height` instead, usually
		 * in units of an ancestor container, so it only shrinks once it would outgrow that.
		 */
		contained?: boolean;
		/** Shows it as it is, like the name of a player, and not with bold, code and maths. */
		literal?: boolean;
	} = $props();

	let sizing = $derived(metrics ?? fitMetrics([text]));
</script>

<!--
	Picks the largest font size (between --fit-min and --fit-max) at which `metrics.length`
	characters fit, without measuring in JS. Pass shared `metrics` to give siblings one font
	size. Broken over L lines, the text needs `length + longestWord * (L - 1)` characters of
	width (each break can strand up to one word's worth of space), so the width allows
	`width * L / (advance * that)` and the height allows `height / (line-height * L)`. The font
	size is the best of those over L, capped so the longest word fits on one line.

	Contained, it fills its parent and fits to it. A hidden copy of the text set at --fit-min
	gives it its height when sized to content, so a parent that sizes to content (a grid row,
	say) grows to fit the text at --fit-min rather than letting it spill out.
-->
{#snippet words()}{#if literal}{text}{:else}<Formatted {text} />{/if}{/snippet}

{#if contained}
	<span class="fit contained" style:--fit-length={sizing.length} style:--fit-word={sizing.longestWord}>
		<span class="ghost" aria-hidden="true">{@render words()}</span>
		<span class="box">
			<span class="text">{@render words()}</span>
		</span>
	</span>
{:else}
	<span class="fit" style:--fit-length={sizing.length} style:--fit-word={sizing.longestWord}>
		<span class="text">{@render words()}</span>
	</span>
{/if}

<style>
	.fit {
		display: block;
		/* Average glyph advance and line height in em, and how many longest words each line
		   break may waste. The defaults are cautious; text that may run a little long (it
		   just takes more room) can loosen them. */
		--advance: var(--fit-advance, 0.6);
		--line-height: var(--fit-line-height, 1.2);
		--slack: calc(var(--fit-word) * var(--fit-slack, 1));
	}

	.fit.contained {
		/* Its own box is the budget, with the cautious estimate, whatever an ancestor set. */
		--fit-width: initial;
		--fit-height: initial;
		--fit-advance: initial;
		--fit-slack: initial;
		position: relative;
		width: 100%;
		height: 100%;
		display: flex;
	}

	/* Sets the smallest height the text fits in, wrapped exactly as it would be at --fit-min. */
	.ghost {
		visibility: hidden;
		margin: auto;
		font-size: var(--fit-min, 0.75em);
	}

	.box {
		position: absolute;
		inset: 0;
		container-type: size;
		display: flex;
	}

	.ghost,
	.text {
		display: block;
		line-height: var(--line-height);
		text-align: center;
		overflow-wrap: anywhere;
	}

	.text {
		--by-width: calc(var(--fit-width, 100cqw) / var(--advance));
		--by-height: calc(var(--fit-height, 100cqh) / var(--line-height));

		font-size: clamp(
			var(--fit-min, 0.75em),
			min(
				max(
					min(var(--by-width) / var(--fit-length), var(--by-height)),
					min(
						var(--by-width) * 2 / (var(--fit-length) + var(--slack) * 1),
						var(--by-height) / 2
					),
					min(
						var(--by-width) * 3 / (var(--fit-length) + var(--slack) * 2),
						var(--by-height) / 3
					),
					min(
						var(--by-width) * 4 / (var(--fit-length) + var(--slack) * 3),
						var(--by-height) / 4
					),
					min(
						var(--by-width) * 5 / (var(--fit-length) + var(--slack) * 4),
						var(--by-height) / 5
					),
					min(
						var(--by-width) * 6 / (var(--fit-length) + var(--slack) * 5),
						var(--by-height) / 6
					),
					min(
						var(--by-width) * 8 / (var(--fit-length) + var(--slack) * 7),
						var(--by-height) / 8
					),
					min(
						var(--by-width) * 10 / (var(--fit-length) + var(--slack) * 9),
						var(--by-height) / 10
					)
				),
				var(--by-width) / var(--fit-word)
			),
			var(--fit-max, 2.5em)
		);
		/* Centred by auto margins, which stay in bounds if the text ever runs over. */
		margin: auto;
	}
</style>
