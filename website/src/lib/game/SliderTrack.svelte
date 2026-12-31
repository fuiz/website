<script lang="ts">
	import { onDestroy } from 'svelte';
	import * as m from '$lib/paraglide/messages.js';
	import type { SliderRange, SliderValueCount } from '$lib/types';
	import Add from '~icons/ui/add';
	import Check from '~icons/ui/check';
	import Remove from '~icons/ui/remove';
	import {
		formatSliderValue,
		isWithinTolerance,
		roundToStep,
		snapSliderValue
	} from './sliderFormat';

	/**
	 * The slider, shared by the player (choosing a value) and the host (showing
	 * where everyone landed).
	 *
	 * It is one row of ticks rather than a rail with a chart stacked above it:
	 * the axis and the histogram are the same object, so a tick simply grows to
	 * however many people picked that value and shrinks to a dot when nobody
	 * did. That keeps the guesses legible against the scale they were made on.
	 */
	let {
		range,
		value = $bindable(undefined),
		unit = undefined,
		interactive = false,
		fine = false,
		fill = false,
		distribution = [],
		correct = undefined,
		tolerance = 0,
		average = undefined,
		label = m.slider_value(),
		onchange
	}: {
		range: SliderRange;
		value?: number | undefined;
		unit?: string | undefined;
		interactive?: boolean;
		/** Adds buttons for a single step either way, where a step is too small to drag. */
		fine?: boolean;
		/** Let the ticks grow into a tall container, for the results screen. */
		fill?: boolean;
		distribution?: SliderValueCount[];
		/** The value that earned points, revealed on the results screen. */
		correct?: number | undefined;
		tolerance?: number;
		/** The room's mean guess, marked on the axis it was measured against. */
		average?: number | undefined;
		/** What the value is, for screen readers */
		label?: string;
		onchange?: (value: number) => void;
	} = $props();

	/**
	 * Ticks are capped so a 0-10000 range doesn't try to draw ten thousand of
	 * them; past the cap each tick stands for a bucket of values. An odd number, so the
	 * middle of the range, where players start, has a tick right in the middle.
	 */
	const MAX_TICKS = 45;

	/** The highest value there is to pick: from 1 to 100 in steps of 25, that is 76. */
	let last = $derived.by(() => {
		const stop = snapSliderValue(range.max, range);
		return stop > range.min ? stop : range.max;
	});

	let span = $derived(Math.max(last - range.min, Number.EPSILON));

	let steps = $derived(Math.round(range.step > 0 ? span / range.step : span) + 1);

	let tickCount = $derived(Math.max(2, Math.min(steps, MAX_TICKS)));

	/** The value a tick sits at. */
	function tickValue(index: number): number {
		return range.min + (index / (tickCount - 1)) * span;
	}

	/** The tick a value belongs to. */
	function tickIndex(at: number): number {
		const ratio = (at - range.min) / span;
		return Math.max(0, Math.min(tickCount - 1, Math.round(ratio * (tickCount - 1))));
	}

	/** How far along the row a value is, as ticks stand in the middle of their columns. */
	function along(at: number): string {
		const ratio = Math.max(0, Math.min(1, (at - range.min) / span));
		return `${((ratio * (tickCount - 1) + 0.5) / tickCount) * 100}%`;
	}

	/** Guesses folded onto the ticks that represent them. */
	let counts = $derived.by(() => {
		const buckets = new Array<number>(tickCount).fill(0);
		for (const entry of distribution) {
			buckets[tickIndex(entry.value)] += entry.count;
		}
		return buckets;
	});

	let maxCount = $derived(Math.max(...counts, 1));
	let hasResults = $derived(distribution.length > 0);

	let targetIndex = $derived(correct === undefined ? undefined : tickIndex(correct));

	/** Where the control actually sits, which is the midpoint until it is moved. */
	let midpoint = $derived((range.min + range.max) / 2);
	let effectiveValue = $derived(value ?? (interactive ? midpoint : undefined));
	let pickedIndex = $derived(effectiveValue === undefined ? undefined : tickIndex(effectiveValue));

	/** Ticks close enough to the correct value to score. */
	function withinMargin(index: number): boolean {
		if (correct === undefined || tolerance <= 0) return false;
		return isWithinTolerance(tickValue(index), correct, tolerance, range);
	}

	/** The characters of a text that take up room. */
	const lengthOf = (text: string) => text.replace(/[\u2066-\u2069]/g, '').length;

	let format = $derived((at: number) => formatSliderValue(at, range, unit));

	/** Whether the ends of the range are too long to have the step buttons between them on a phone. */
	let wideEnds = $derived(
		[range.min, last].some((end) => end.toString().length + (unit?.length ?? 0) > 8)
	);

	// The bubble names the correct value once results are in, and whatever the
	// player is currently on before that.
	let bubbleIndex = $derived(targetIndex ?? pickedIndex);
	let bubbleValue = $derived(correct ?? effectiveValue);
	let showBubble = $derived(bubbleValue !== undefined && bubbleIndex !== undefined);

	/** Over the bars rather than on the answer's own, where it would cover taller ones beside it. */
	let answerOnTop = $derived(hasResults && correct !== undefined);

	let rail = $state<HTMLDivElement>();
	let control = $state<HTMLInputElement>();

	/**
	 * Moves the value to the tick under the pointer. The native input can't do
	 * this for us: iOS Safari ignores taps on a range track and only drags from
	 * the thumb, which here is invisible and doesn't line up with the ticks.
	 */
	function pick(event: PointerEvent) {
		if (!rail) return;
		const box = rail.getBoundingClientRect();
		let fraction = (event.clientX - box.left) / box.width;
		if (getComputedStyle(rail).direction === 'rtl') fraction = 1 - fraction;
		// Ticks sit at the centres of their columns, so the ends of the range are
		// half a column in from the edges.
		const ratio = Math.max(0, Math.min(1, (fraction * tickCount - 0.5) / (tickCount - 1)));
		set(range.min + ratio * span);
	}

	function set(to: number) {
		const next = snapSliderValue(to, range);
		if (next === value) return;
		value = next;
		onchange?.(next);
	}

	const HOLD_DELAY = 400;
	const HOLD_INTERVAL = 60;

	let holding: ReturnType<typeof setTimeout> | undefined;

	function stopHolding() {
		clearTimeout(holding);
		holding = undefined;
	}

	/** Whether the button was held long enough to step by itself, so letting go adds no step. */
	let repeated = false;

	/** Steps on for as long as a button is held. */
	function hold(event: PointerEvent, by: 1 | -1) {
		if (event.button !== 0) return;
		stopHolding();
		repeated = false;
		const repeat = () => {
			repeated = true;
			set((value ?? midpoint) + by * range.step);
			holding = setTimeout(repeat, HOLD_INTERVAL);
		};
		holding = setTimeout(repeat, HOLD_DELAY);
	}

	onDestroy(stopHolding);

	function grab(event: PointerEvent) {
		if (!rail || event.button !== 0 || !event.isPrimary) return;
		rail.setPointerCapture(event.pointerId);
		// So the arrow keys carry on from wherever the pointer left it. The press itself would take
		// the focus away again, if it weren't for `onmousedown`.
		control?.focus({ preventScroll: true });
		pick(event);
	}

	function drag(event: PointerEvent) {
		if (rail?.hasPointerCapture(event.pointerId)) pick(event);
	}
</script>

{#snippet stepButton(by: 1 | -1, label: string)}
	<button
		type="button"
		title={label}
		aria-label={label}
		onpointerdown={(event) => hold(event, by)}
		onpointerup={stopHolding}
		onpointerleave={stopHolding}
		onpointercancel={stopHolding}
		oncontextmenu={(event) => event.preventDefault()}
		onclick={(event) => {
			// A press from the keyboard has no pointer, so nothing was held.
			if (event.detail === 0 || !repeated) set((value ?? midpoint) + by * range.step);
		}}
	>
		{#if by === 1}<Add height="1.4em" />{:else}<Remove height="1.4em" />{/if}
	</button>
{/snippet}

<div class={['track', { 'has-results': hasResults, fill, bare: !showBubble && !hasResults }]} style:--n={tickCount}>
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<!-- The input inside is the accessible control; this only handles pointers. -->
	<div
		class={['rail', { interactive }]}
		bind:this={rail}
		onpointerdown={interactive ? grab : undefined}
		onpointermove={interactive ? drag : undefined}
		onmousedown={interactive ? (event) => event.preventDefault() : undefined}
	>
		{#if average !== undefined}
			<!-- A number on its own says nothing about a distribution; on the axis
			     it shows at a glance which way the room leaned of the answer.
			     Ahead of the ticks, so it passes behind them and the answer's label. -->
			<span
				class="average"
				data-appear="4"
				style:--along={along(average)}
				title="{m.average_guess()}: {format(roundToStep(average, range))}"
			></span>
		{/if}
		{#if answerOnTop && targetIndex !== undefined}
			<span class="stem" data-appear="2" style:--along={along(tickValue(targetIndex))}></span>
		{/if}

		<div class="ticks">
			{#each { length: tickCount } as _, index (index)}
				<span
					class={['tick', {
						target: index === targetIndex,
						picked: correct === undefined && index === pickedIndex,
						'in-margin': withinMargin(index),
						empty: hasResults && counts[index] === 0
					}]}
					data-keep={interactive ? undefined : `tick-${index}`}
					data-appear={interactive ? undefined : 2}
					data-stretch
					style:--h="{hasResults ? (counts[index] / maxCount) * 100 : 0}%"
					title={hasResults ? `${format(snapSliderValue(tickValue(index), range))} — ${counts[index]}` : undefined}
				>
					{#if showBubble && !answerOnTop && index === bubbleIndex && bubbleValue !== undefined}
						<!-- Rides its own tick rather than a row of its own, so it points at
						     the bar it names however tall that bar happens to be. -->
						<span
							class={['bubble', { correct: correct !== undefined }]}
							data-keep={interactive ? 'mine' : undefined}
							style:--along="{(index / (tickCount - 1)) * 100}%"
							style:--length={lengthOf(format(bubbleValue))}
						>
							{#if correct !== undefined}
								<Check height="0.85em" title={m.correct()} />
							{/if}
							{format(bubbleValue)}
						</span>
					{/if}
				</span>
			{/each}
		</div>

		{#if answerOnTop && targetIndex !== undefined && correct !== undefined}
			<span
				class="bubble correct on-top"
				data-appear="2"
				style:--along={along(tickValue(targetIndex))}
				style:--length={lengthOf(format(correct))}
			>
				<Check height="0.85em" title={m.correct()} />
				{format(correct)}
			</span>
		{/if}

		{#if interactive}
			<!-- The real control sits invisibly over the ticks, so the keyboard and
			     screen readers keep working while the ticks do the drawing. Pointers
			     are handled by the rail. -->
			<input
				class="control"
				bind:this={control}
				type="range"
				min={range.min}
				max={range.max}
				step={range.step}
				aria-label={label}
				aria-valuetext={format(effectiveValue ?? midpoint)}
				value={effectiveValue ?? midpoint}
				oninput={(event) => {
					const next = Number(event.currentTarget.value);
					value = next;
					onchange?.(next);
				}}
			/>
		{/if}
	</div>

	{#if average !== undefined}
		<div class="average-row">
			<span
				class="bubble average-bubble"
				data-appear="4"
				style:--along={along(average)}
			>
				<span class="bubble-value">{format(roundToStep(average, range))}</span>
				<span class="bubble-label">{m.average_guess()}</span>
			</span>
		</div>
	{/if}

	<div class={['ends', { wide: wideEnds }]}>
		<span data-keep={interactive ? undefined : 'low'} data-appear={interactive ? undefined : 2}>{format(range.min)}</span>
		{#if interactive && fine}
			<div class="steps">
				{@render stepButton(-1, m.decrease())}
				{@render stepButton(1, m.increase())}
			</div>
		{/if}
		<span data-keep={interactive ? undefined : 'high'} data-appear={interactive ? undefined : 2}>{format(last)}</span>
	</div>
</div>

<style>
	.track {
		width: 100%;
		display: flex;
		flex-direction: column;
		container: track / inline-size;
	}

	/* How far along the scale a mark is, from the left whichever way the page runs. */
	.average,
	.stem,
	.bubble {
		--x: var(--along);
	}

	.average:dir(rtl),
	.stem:dir(rtl),
	.bubble:dir(rtl) {
		--x: calc(100% - var(--along));
	}

	/* A label reaches as far to either side of its mark as the mark is along the scale, so
	   one at an end stays on the screen. It always reaches the width of its tail, which is
	   right at the mark. */
	.bubble {
		position: absolute;
		left: 50%;
		bottom: calc(100% + 0.4em);
		translate: calc(-1 * clamp(0.7em, var(--x), 100% - 0.7em));
		display: inline-flex;
		align-items: center;
		gap: 0.25em;
		padding: 0.3em 0.6em;
		border-radius: 0.45em;
		background: var(--primary);
		color: var(--on-primary);
		font-family: var(--alternative-font);
		font-weight: 800;
		white-space: nowrap;
	}

	/* With a long unit it gets smaller, to stay on a phone's screen. */
	.bubble:not(.average-bubble) {
		font-size: min(1em, 100cqw / (0.6 * var(--length) + 2.4));
	}

	.bubble.correct {
		background: var(--correct);
		color: var(--palette-light);
	}

	/* The tick has room around it in its own picture */
	.bubble.correct > :global(svg) {
		margin-inline-start: -0.2em;
	}

	.bubble.on-top {
		left: var(--x);
		top: 0;
		bottom: auto;
	}

	/* Ties the label to the answer's bar, wherever that ends. */
	.stem {
		position: absolute;
		left: var(--x);
		top: 2.6em;
		bottom: 0;
		width: 0.14em;
		translate: -50%;
		background: var(--correct);
		pointer-events: none;
	}

	/* The tail that ties the label to its tick. */
	.bubble::after {
		content: '';
		position: absolute;
		top: 100%;
		left: clamp(0.7em, var(--x), 100% - 0.7em);
		translate: -50%;
		border-inline: 0.35em solid transparent;
		border-top: 0.38em solid var(--primary);
	}

	.bubble.correct::after {
		border-top-color: var(--correct);
	}

	.rail {
		position: relative;
		/* The labels size themselves against it. */
		container-type: inline-size;
	}

	/* Given a tall container the ticks take the slack, since the spread of guesses is
	   the content of the screen, so it should be what grows. */
	.track.fill {
		height: 100%;
	}

	.track.fill .rail {
		flex: 1;
		/* Room for the answer's label and the smallest bars, so it never runs up into the
		   question. */
		min-height: 5.6em;
	}

	.track.fill .ticks {
		position: absolute;
		inset: 0;
		height: auto;
	}

	.ticks {
		display: grid;
		grid-template-columns: repeat(var(--n), minmax(0, 1fr));
		align-items: end;
		height: 7em;
		/* Headroom the bubble sits in. Bars measure against what's left, so the
		   tallest can never grow up into its own label. */
		padding-top: 2.6em;
		box-sizing: border-box;
	}

	/* Just the scale has no label to leave room for, and the picture above can use it. */
	.track.bare:not(.fill) .ticks {
		height: auto;
		padding-top: 0;
	}

	.tick {
		position: relative;
		justify-self: center;
		width: min(0.8em, 60%);
		border-radius: 1em;
		background: color-mix(in srgb, var(--on-surface) 30%, transparent);
		/* Every tick keeps a floor so the scale stays readable where nobody
		   guessed; results grow from there. */
		height: max(1.5em, var(--h));
		transition: height 150ms var(--ease-out);
	}

	/* A value nobody picked drops back to a dot, so an unused step recedes
	   without leaving a hole in the scale. */
	.has-results .tick.empty {
		/* Round, and never wider than the column, which would push the bars aside on a phone. */
		width: min(0.34em, 80%);
		height: auto;
		aspect-ratio: 1;
		background: color-mix(in srgb, var(--on-surface) 22%, transparent);
	}

	/* The margin that still scores, shown as a lighter run either side. */
	.tick.in-margin {
		background: var(--correct-soft);
	}

	.tick.target {
		background: var(--correct);
		width: min(1.25em, 85%);
		/* Always the tallest thing on the row, whatever the counts do. */
		height: max(2.6em, var(--h));
	}

	.tick.picked {
		background: var(--primary);
		width: min(1.25em, 85%);
		height: max(2.6em, var(--h));
	}

	/* Dashed and neutral, so it never competes with the answer's solid mark. */
	.average {
		position: absolute;
		left: var(--x);
		/* Clear of the ticks' headroom, so it never pokes out above the answer's label. */
		top: 2.6em;
		bottom: 0;
		width: 0;
		translate: -50%;
		border-left: 0.14em dashed color-mix(in srgb, var(--on-surface) 45%, transparent);
		pointer-events: none;
	}

	/* Claims the gesture outright, so a drag along the ticks moves the value
	   instead of scrolling or zooming the page, or selecting the bubble's text
	   on a long press. */
	.rail.interactive {
		touch-action: none;
		-webkit-user-select: none;
		user-select: none;
		cursor: pointer;
	}

	.control {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		margin: 0;
		opacity: 0;
		pointer-events: none;
	}

	/* The input is invisible, so the focus ring has to go on what is drawn. */
	.rail:has(.control:focus-visible) .ticks {
		outline: 3px solid var(--secondary);
		outline-offset: 0.3em;
		border-radius: 0.3em;
	}

	/* Mirrors the answer's bubble, hanging under the axis instead of over it, and
	   outlined rather than filled so the answer stays the louder of the two. */
	.average-row {
		padding-top: 0.45em;
		/* The label is moved from the left whichever way the page runs. */
		direction: ltr;
	}

	/* A name longer than the screen is wide takes two lines. */
	.average-bubble {
		position: relative;
		display: flex;
		width: max-content;
		max-width: 100%;
		box-sizing: border-box;
		white-space: normal;
		text-align: center;
		left: var(--x);
		bottom: auto;
		/* Solid grey rather than an outline: it should read as a second marker,
		   not as a disabled version of the answer. */
		background: color-mix(in srgb, var(--on-surface) 16%, var(--surface));
		color: var(--on-surface);
		border: none;
		flex-direction: column;
		gap: 0;
		line-height: 1.1;
		padding: 0.25em 0.6em;
	}

	.average-bubble::after {
		top: auto;
		bottom: 100%;
		border-top: none;
		border-bottom: 0.38em solid color-mix(in srgb, var(--on-surface) 16%, var(--surface));
	}

	.bubble-value {
		font-weight: 800;
	}

	/* Named, so a bare second number on the axis isn't left to be guessed at. */
	.bubble-label {
		font-size: 0.62em;
		font-weight: 700;
		opacity: 0.75;
		text-transform: uppercase;
		letter-spacing: 0.03em;
	}

	.ends {
		display: flex;
		justify-content: space-between;
		gap: 1em;
		font-family: var(--alternative-font);
		font-weight: 700;
		font-size: 0.9em;
		margin-top: 0.3em;
	}

	.ends > span {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
		opacity: 0.7;
	}

	/* Right under the first and the last tick, which stand well in from the edges when there
	   are only a few, or from the edge when longer than a tick has room for. */
	.ends:not(.wide, :has(.steps)) {
		gap: 0;
	}

	.ends:not(.wide, :has(.steps)) > span {
		flex: 0 1 auto;
		box-sizing: border-box;
		min-width: calc(100% / var(--n));
		/* Keeps two long ones apart. */
		padding-inline: min(0.25em, 10% / var(--n));
		text-align: center;
	}

	.ends.wide {
		flex-wrap: wrap;
		row-gap: 0;
	}

	.ends.wide > span {
		flex: auto;
	}

	.wide .steps {
		order: 1;
		flex-basis: 100%;
		justify-content: center;
	}

	/* Nor is there room between them with the text set very large. */
	@container track (max-width: 12em) {
		.ends:has(.steps) {
			flex-wrap: wrap;
			row-gap: 0;
		}

		.ends:has(.steps) > span {
			flex: auto;
		}

		.ends .steps {
			order: 1;
			flex-basis: 100%;
			justify-content: center;
		}
	}

	.steps {
		flex: none;
		display: flex;
		gap: 0.6em;
		margin-top: 0.3em;
	}

	.steps button {
		appearance: none;
		display: grid;
		place-items: center;
		width: 2.8em;
		height: 2.8em;
		padding: 0;
		border: 1px solid var(--outline);
		border-radius: 0.7em;
		background: var(--surface);
		color: inherit;
		font: inherit;
		cursor: pointer;
		/* Quick taps are steps, not a zoom, and a long press selects nothing. */
		touch-action: manipulation;
		-webkit-user-select: none;
		user-select: none;
		-webkit-touch-callout: none;
	}

	.steps button:hover {
		background-image: linear-gradient(var(--hover), var(--hover));
	}

	.steps button:focus-visible {
		outline: 3px solid var(--on-surface);
		outline-offset: 2px;
	}

	.ends > :last-child {
		text-align: end;
	}

	/* The ticks are nothing but fills, which forced colors would drop. */
	@media (forced-colors: active) {
		.tick,
		.stem,
		.bubble:not(.average-bubble) {
			forced-color-adjust: none;
		}

		.tick,
		.has-results .tick.empty {
			background: GrayText;
		}

		.tick.target,
		.tick.picked,
		.stem,
		.bubble:not(.average-bubble) {
			background: Highlight;
			color: HighlightText;
		}

		.bubble:not(.average-bubble)::after {
			border-top-color: Highlight;
		}

		.average-bubble {
			border: 1px solid;
		}
	}

	/* Older iPads can't mix colours, and would show no scale at all. */
	@supports not (color: color-mix(in srgb, red, red)) {
		.tick,
		.has-results .tick.empty {
			background: var(--outline);
		}

		.tick.in-margin {
			background: rgb(0 114 178 / 35%);
		}

		.tick.target {
			background: var(--correct);
		}

		.tick.picked {
			background: var(--primary);
		}

		.average {
			border-left: 0.14em dashed var(--on-surface-variant);
		}

		.average-bubble {
			background: var(--surface-container-high);
		}

		.average-bubble::after {
			border-bottom: 0.38em solid var(--surface-container-high);
		}
	}
</style>
