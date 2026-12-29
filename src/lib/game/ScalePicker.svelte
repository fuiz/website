<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import { formatPercent } from '$lib/percent';
	import type { ScaleLabels, ScaleStyle } from '$lib/types';

	/**
	 * The row of numbered buttons an agreement or NPS scale is answered on,
	 * shared by the player (picking) and the host (showing the spread).
	 *
	 * When `counts` is supplied each button grows a column above it, so results
	 * land on exactly the control players just used.
	 */
	let {
		points,
		labels,
		style = 'Agreement',
		fill = false,
		selected = undefined,
		counts = undefined,
		total = undefined,
		interactive = false,
		onpick
	}: {
		points: number[];
		labels: ScaleLabels;
		/** NPS splits its range into named bands; an agreement scale does not. */
		style?: ScaleStyle;
		/** Let the columns grow into a tall container, for the results screen. */
		fill?: boolean;
		selected?: number | undefined;
		/** One count per point, aligned with `points`. */
		counts?: number[] | undefined;
		/** Responses in total, so counts can be shown as shares of the room. */
		total?: number | undefined;
		interactive?: boolean;
		onpick?: (value: number) => void;
	} = $props();

	let maxCount = $derived(Math.max(...(counts ?? [0]), 1));

	// NPS runs 0..10, which is too many buttons to keep on one line on a phone;
	// a 1..5 scale always fits.
	let dense = $derived(points.length > 7);

	/**
	 * The three bands a Net Promoter Score is read in.
	 *
	 * Deliberately not the conventional red/amber/green: this codebase avoids
	 * red-green pairs (see `--correct`), so the ramp runs red to orange to teal,
	 * which orders the same way without asking anyone to tell red from green.
	 */
	const NPS_BANDS = [
		{ label: m.detractors, palette: 0, upTo: 6 },
		{ label: m.passives, palette: 3, upTo: 8 },
		{ label: m.promoters, palette: 5, upTo: 10 }
	];

	function bandFor(value: number) {
		if (style !== 'Nps') return undefined;
		return NPS_BANDS.find((band) => value <= band.upTo) ?? NPS_BANDS[NPS_BANDS.length - 1];
	}

	/** Each band paired with how many points it covers, for the legend below. */
	let bandSpans = $derived.by(() => {
		if (style !== 'Nps') return [];
		return NPS_BANDS.map((band) => {
			const covered = points.filter((point) => bandFor(point) === band);
			return { ...band, from: covered[0], span: covered.length };
		}).filter((band) => band.span > 0);
	});

	/** A point's palette: its band on NPS, otherwise one colour throughout. */
	function paletteOf(value: number): number {
		return bandFor(value)?.palette ?? 0;
	}

	/** Names the two ends for screen readers, which don't see the labels beside the numbers. */
	function nameOf(value: number): string {
		const end =
			value === points[0] ? labels.low : value === points.at(-1) ? labels.high : undefined;
		return end ? `${value}, ${end}` : String(value);
	}

	/** Counts read better as shares of the room than as raw tallies. */
	function tally(count: number): string {
		if (total === undefined || total <= 0) return String(count);
		const share = formatPercent(count / total);
		// Eleven columns have no room for the space of "13 %"
		return dense ? share.replace(/\s/g, '') : share;
	}
</script>

<!-- The column count is driven by the data rather than `auto-fit`, which with a
     zero minimum happily invents empty tracks. When counts are shown the bars
     have to stay directly above their numbers, so that layout never wraps. -->
<div
	class="scale"
	class:dense
	class:odd={points.length % 2 === 1}
	class:fill
	class:has-counts={counts !== undefined}
	class:has-ends={labels.low || labels.high}
	class:roomy={interactive && points.length <= 4}
	style:--n={points.length}
	style:--half={Math.ceil(points.length / 2)}
>
	<div class="row">
		{#if labels.low}
			<span class="end" data-keep="low"><bdi>{labels.low}</bdi></span>
		{/if}

		<div class="chart">
			{#if counts}
				<div class="columns">
					{#each points as point, index (point)}
						{@const count = counts[index] ?? 0}
						<div class={['column', `palette-${paletteOf(point)}`]}>
							<span class="column-space">
								<span class="column-room" style:--h="{(count / maxCount) * 100}%">
									<span class="column-bar" data-grow="up"></span>
								</span>
							</span>
							<span class="tally" data-appear class:whole={count === total}>
								<span class="for-screen-readers">{nameOf(point)}:</span>
								{tally(count)}
							</span>
						</div>
					{/each}
				</div>
			{/if}

			<div class="points" aria-hidden={counts ? 'true' : undefined}>
				{#each points as point, index (point)}
					{@const voted = (counts?.[index] ?? 0) > 0}
					{#if interactive}
						<button
							type="button"
							class={['point', `palette-${paletteOf(point)}`]}
							class:selected={selected === point}
							data-keep="point-{point}"
							aria-pressed={selected === point}
							aria-label={nameOf(point)}
							onclick={() => onpick?.(point)}
						>
							{point}
						</button>
					{:else}
						<div
							class={['point', `palette-${paletteOf(point)}`]}
							class:selected={selected === point}
							data-keep="point-{point}"
							data-appear="2"
							class:voted
						>
							{point}
						</div>
					{/if}
				{/each}
			</div>

			{#if bandSpans.length > 0 && counts}
				<!-- Which stretch of the scale each band covers, so the score above
				     can be read off the row it came from. -->
				<div class="bands" data-appear>
					{#each bandSpans as band (band.palette)}
						<span
							class={['band', `palette-${band.palette}`]}
							style:--span={band.span}
							style:--length={band.label().length}
						>
							{band.label()}
						</span>
					{/each}
				</div>
				<!-- The names again where the bands are too short to hold them. -->
				<ul class="legend" data-appear>
					{#each bandSpans as band (band.palette)}
						<li class={`palette-${band.palette}`}>
							<span class="swatch"></span>
							<span>{band.label()} <span dir="ltr">{band.from}–{band.upTo}</span></span>
						</li>
					{/each}
				</ul>
			{/if}
		</div>

		{#if labels.high}
			<span class="end end-high" data-keep="high"><bdi>{labels.high}</bdi></span>
		{/if}
	</div>

	{#if labels.mid}
		<div class="mid">{labels.mid}</div>
	{/if}
</div>

<style>
	.for-screen-readers {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

	.scale {
		--chip: 3.2em;
		width: 100%;
		/* The layout answers to the room it is given, not to the device: the
		   player's card is narrow on a wide screen, where a viewport query would
		   keep the end labels inline and squeeze the numbers down to dots. Named,
		   because .points and .column are containers too and would otherwise
		   answer the query below for their own descendants. */
		container: scale / inline-size;
		display: flex;
		flex-direction: column;
		gap: 0.35em;
	}

	/* With so few buttons they can be bigger, which also gives the end labels room. */
	.scale.roomy {
		--chip: 5em;
	}

	/* Given a tall container the columns take the slack: the distribution is the
	   point of the screen, so it should be the thing that grows. */
	.scale.fill {
		height: 100%;
	}

	.scale.fill .row {
		flex: 1;
		min-height: 0;
	}

	.scale.fill.has-counts .row {
		grid-template-rows: minmax(3em, 1fr) auto;
	}

	.scale.fill .columns {
		height: auto;
	}

	/* The end labels sit beside the scale rather than beneath it: they name the
	   two extremes, so they belong at the two extremes, right up against the
	   numbers. Both sides are held open when only one is named, which keeps the
	   scale in the middle. */
	.row {
		--points-row: 1;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 0.25em 0.8em;
	}

	.has-ends .row {
		grid-template-columns:
			minmax(7.2em, 1fr)
			minmax(0, calc(var(--n) * (var(--chip) + 0.4em)))
			minmax(7.2em, 1fr);
	}

	/* A long scale's own words, such as "Extremely likely", stay on one line. */
	.dense.has-ends .row {
		grid-template-columns:
			minmax(9em, 1fr)
			minmax(0, calc(var(--n) * (var(--chip) + 0.4em)))
			minmax(9em, 1fr);
	}

	.has-counts .row {
		--points-row: 2;
	}

	/* Its parts share the row's grid, so the end labels can line up with the
	   numbers whatever stands above and below them. */
	.chart {
		display: contents;
	}

	.has-ends .chart > * {
		grid-column: 2;
	}

	.points {
		grid-row: var(--points-row);
		align-self: center;
	}

	.end {
		grid-row: var(--points-row);
		grid-column: 1;
		align-self: center;
		text-align: end;
		min-width: 0;
		font-size: 0.9em;
		font-family: var(--alternative-font);
		font-weight: 700;
		opacity: 0.75;
		overflow-wrap: anywhere;
	}

	.end-high {
		grid-column: 3;
		text-align: start;
	}

	.mid {
		text-align: center;
		font-size: 0.85em;
		opacity: 0.7;
	}

	.columns,
	.points,
	.bands {
		display: grid;
		grid-template-columns: repeat(var(--n), minmax(0, 1fr));
		gap: 0.4em;
		justify-items: center;
		width: 100%;
		/* Keeps the row from stretching into a wall of squares on a projector,
		   while still shrinking on a phone. */
		max-width: calc(var(--n) * (var(--chip) + 0.4em));
		margin-inline: auto;
	}

	/* The chips size their labels off this; see .point. */
	.points {
		container-type: inline-size;
		--cols: var(--n);
		--point-gap: 0.4em;
	}

	.bands {
		container-type: inline-size;
	}

	.columns > *,
	.points > *,
	.bands > * {
		width: 100%;
	}

	.columns {
		height: 5em;
		align-items: end;
	}

	.column {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: flex-end;
		gap: 0.25em;
		height: 100%;
		/* So the share below can size itself against its own column. */
		container-type: inline-size;
	}

	/* What the share below leaves over, for the tallest bar to fill and the others to be
	   measured against. */
	.column-space {
		flex: 1;
		min-height: 0;
		width: 100%;
		display: flex;
		align-items: end;
	}

	/* Same element as the multiple-choice statistics: a solid fill inside a
	   thick deeper border, with a stub left over so a point nobody picked still
	   shows a column rather than vanishing. */
	.column-room {
		width: 100%;
		height: max(0.5em, var(--h));
	}

	.column-bar {
		display: block;
		height: 100%;
		min-height: 0.5em;
		border-radius: 0.45em;
		background: var(--btn-bg);
		border: 0.15em solid var(--btn-deep);
		box-sizing: border-box;
	}

	/* A share of the room reads better than a raw count, and the pill keeps it
	   legible where a bare number would sit on top of the bar.
	   Sized to the column, not to its text: content-width pills would make "0%"
	   narrower than "21%", so the stack would stop reading as one column. */
	.tally {
		position: relative;
		width: 100%;
		box-sizing: border-box;
		text-align: center;
		/* Eleven columns on a laptop leave a chip narrower than "13%" at the
		   nominal size. Shrinking the text keeps the pill the chip's width;
		   letting the pill grow instead makes neighbours collide. */
		font-size: min(0.75em, 45cqw);
		font-family: var(--alternative-font);
		font-weight: 700;
		padding: 0.15em 0.1em;
		border-radius: 0.35em;
		background: var(--surface-container-high);
		border: 0.1em solid var(--outline);
		white-space: nowrap;
	}

	.point {
		appearance: none;
		font: inherit;
		font-family: var(--alternative-font);
		font-weight: 800;
		/* The label's size, capped at half the chip's width so it can't outgrow a chip
		   squeezed narrow by the end labels beside the scale. */
		--point-size: 1.25em;
		font-size: min(
			var(--point-size),
			(100cqw - (var(--cols) - 1) * var(--point-gap)) / var(--cols) * 0.5
		);
		aspect-ratio: 1;
		width: 100%;
		min-width: 0;
		/* Without this the 0.12em border sits outside the track, so a chip is
		   wider than the bar above it and the column stops lining up. */
		box-sizing: border-box;
		/* A two-digit label must never spill out of its own button. */
		overflow: hidden;
		display: grid;
		place-items: center;
		border-radius: 0.5em;
		border: 0.12em solid var(--outline);
		background: var(--surface-container-high);
		color: inherit;
		transition:
			transform var(--quick) var(--ease-out),
			background var(--quick) var(--ease-out),
			color var(--quick) var(--ease-out);
	}

	button.point {
		cursor: pointer;
	}

	button.point:where(:focus-visible) {
		border-color: var(--primary);
		transform: translateY(-0.1em);
	}

	/* A finger leaves the last point it touched pointed at */
	@media (hover: hover) {
		button.point:where(:hover) {
			border-color: var(--primary);
			transform: translateY(-0.1em);
		}
	}

	button.point:focus-visible {
		outline: 3px solid var(--on-surface);
		outline-offset: 2px;
	}

	.point.selected {
		background: var(--primary);
		border-color: var(--primary);
		color: var(--on-primary);
	}

	/* Only the points somebody actually chose light up, so the shape of the
	   room's answer is readable from the number row alone. */
	.point.voted {
		background: var(--btn-bg);
		border-color: var(--btn-deep);
		color: var(--palette-light);
	}

	.band {
		grid-column: span var(--span);
		box-sizing: border-box;
		text-align: center;
		/* The name shrinks to stay whole over the points it covers. */
		font-size: min(
			0.7em,
			100cqw * var(--span) / var(--n) / (0.68 * var(--length) + 1.2)
		);
		font-family: var(--alternative-font);
		font-weight: 700;
		padding: 0.15em 0.3em;
		border-radius: 0.3em;
		background: var(--btn-bg);
		color: var(--palette-light);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.legend {
		display: none;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.1em 0.9em;
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: 0.75em;
		font-weight: 700;
		order: 2;
	}

	.legend li {
		display: flex;
		align-items: center;
		gap: 0.35em;
	}

	.swatch {
		width: 0.8em;
		height: 0.8em;
		border-radius: 0.2em;
		background: var(--btn-bg);
	}

	.dense .point {
		--point-size: 1em;
		border-radius: 0.4em;
	}

	/* A long scale needs the whole width well before a phone: with the end labels
	   beside it, eleven numbers on a tablet shrink to little tiles. So its labels
	   go underneath sooner. */
	@container scale (max-width: 1100px) {
		.dense.has-ends .row {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: 0.3em 0.5em;
			box-sizing: border-box;
			width: 100%;
			max-width: calc(var(--n) * (var(--chip) + 0.4em));
			margin-inline: auto;
		}

		.dense.has-ends .chart > * {
			grid-column: 1 / -1;
		}

		.dense .end {
			grid-row: auto;
			order: 1;
			align-self: start;
			text-align: start;
		}

		.dense .end-high {
			grid-column: 2;
			text-align: end;
		}
	}

	/* Buttons to press come first: with no bar chart above to line up with, they keep the
	   width, and the labels go under them, up to the size a tablet shows. */
	@container scale (max-width: 820px) {
		.has-ends:not(.has-counts) .row {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: 0.3em 0.5em;
			box-sizing: border-box;
			width: 100%;
			max-width: calc(var(--n) * (var(--chip) + 0.4em));
			margin-inline: auto;
		}

		.has-ends:not(.has-counts) .chart > * {
			grid-column: 1 / -1;
		}

		.has-ends:not(.has-counts) .end {
			grid-row: auto;
			order: 1;
			align-self: start;
			text-align: start;
			/* However large the text is set, a word like "Extremely" stays whole. */
			font-size: min(0.8em, 8cqw);
		}

		.has-ends:not(.has-counts) .end-high {
			grid-column: 2;
			text-align: end;
		}

		/* Eleven buttons across a phone leave ~25px each, too tight to read and
		   too small to hit. Without a bar chart to stay aligned to, a long scale
		   wraps into two comfortable rows instead. */
		.dense:not(.has-counts) .points {
			grid-template-columns: repeat(var(--half), minmax(0, 1fr));
			--cols: var(--half);
		}

		.dense:not(.has-counts) .point {
			--point-size: 1.2em;
			aspect-ratio: auto;
			min-height: 2.8em;
		}

		/* Over two even rows the low end is at the top, so its name goes there: under them it
		   would seem to be about the 6. */
		.dense.has-ends:not(.odd):not(.has-counts) .row {
			--points-row: 2;
		}

		.dense.has-ends:not(.odd):not(.has-counts) .end:not(.end-high) {
			grid-row: 1;
		}

		.dense.has-ends:not(.odd):not(.has-counts) .end-high {
			grid-row: 3;
		}

		/* With one too many for two even rows, the first stands beside both. */
		.dense.odd:not(.has-counts) .point:first-child {
			grid-row: span 2;
		}
	}

	/* In px, not em: inside a container query `em` resolves against the
	   container's own font-size, and the host sets a larger one, so an em
	   threshold quietly demanded *more* width on the very screen that has the
	   most, and stacked the labels there too. */
	@container scale (max-width: 560px) {
		.point {
			--point-size: 1em;
		}

		.columns {
			height: 3.5em;
		}

		/* Side labels would squeeze the scale itself on a phone, so they drop
		   under it, still at their own ends. */
		.has-ends .row {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: 0.3em 0.5em;
			/* No wider than the numbers, so the labels stay under the two ends. */
			box-sizing: border-box;
			width: 100%;
			max-width: calc(var(--n) * (var(--chip) + 0.4em));
			margin-inline: auto;
		}

		.has-ends .chart > * {
			grid-column: 1 / -1;
		}

		.end {
			grid-row: auto;
			order: 1;
			align-self: start;
			text-align: start;
			font-size: 0.8em;
		}

		.end-high {
			grid-column: 2;
			text-align: end;
		}

		/* With counts the rows must line up, so the scale stays on one line and
		   gives back the space the gaps were taking. */
		.dense.has-counts .points,
		.dense.has-counts .columns,
		.dense.has-counts .bands {
			gap: 0.15em;
			--point-gap: 0.15em;
		}

		.dense.has-counts .point {
			--point-size: 0.75em;
		}

		.dense.has-counts .tally {
			font-size: min(0.55em, 42cqw);
			padding: 0.05em 0;
		}

		/* "100%" is one figure longer */
		.dense.has-counts .tally.whole {
			font-size: min(0.55em, 34cqw);
		}

		.band {
			height: 0.5em;
			font-size: 1em;
			padding: 0;
			color: transparent;
		}

		.legend {
			display: flex;
		}
	}
</style>
