<script lang="ts">
	import { getContext, tick } from 'svelte';
	import { celebration, streakRun } from '$lib/feedback/celebration';
	import { formatNumber } from '$lib/numbers';
	import * as m from '$lib/paraglide/messages.js';
	import History from '~icons/material-symbols/history';
	import LocalFireDepartment from '~icons/material-symbols/local-fire-department-rounded';
	import Lock from '~icons/material-symbols/lock-outline';
	import type { Recap, RecapVerdict } from './context';
	import RecapDot from './RecapDot.svelte';
	import { verdictLabel } from './verdict';

	/**
	 * The player's finished slides as a labelled pill under the top bar of every
	 * player screen. Tapping a dot, or the label for the latest one, opens that
	 * slide in place of the game. While the player owes an answer the pill is
	 * locked, so looking back can never cost them a question.
	 *
	 * The dots are one stop for the keyboard, stepped through with the arrow
	 * keys, so a long game doesn't stand between a player and the answers.
	 */
	let {
		recap,
		pending,
		celebrate = false
	}: {
		recap: Recap;
		/** The verdict on the slide being shown right now, before it is over. */
		pending?: RecapVerdict;
		/**
		 * Whether the slide being shown was answered right and is being
		 * celebrated. Its dot fills in, and a run of right answers is joined up
		 * by a gold band, as a streak calendar joins up days, with the count
		 * beside the pill.
		 */
		celebrate?: boolean;
	} = $props();

	const slideIndex = getContext<(() => number | undefined) | undefined>('slideIndex');

	// The slide being shown is in the recap a moment before its screen goes, and would have
	// two dots.
	let entries = $derived(
		pending === undefined
			? recap.entries
			: recap.entries.filter((entry) => entry.index !== slideIndex?.())
	);

	let run = $derived(celebrate ? streakRun(entries) : undefined);
	/** A run of one is no streak. */
	let streak = $derived(run !== undefined && run.count > 1 ? run : undefined);

	let scroller = $state<HTMLElement>();
	/** The dots themselves, which can grow while the strip around them doesn't. */
	let track = $state<HTMLElement>();
	/** The room there is for the dots, whether or not they fill it. */
	let frame = $state<HTMLElement>();
	/** Dots scrolled out of view at the start, for long games. */
	let hidden = $state(0);
	/** The width in pixels of as many whole dots as fit, when not all of them do. */
	let dotsWidth = $state<number>();

	/** Whether the dots run right to left, which flips which end is newest. */
	function rtl() {
		return scroller !== undefined && getComputedStyle(scroller).direction === 'rtl';
	}

	/** Never cuts a dot in half, and keeps room for the count of those before. */
	function fit() {
		if (!frame || !track) return;
		const dots = track.querySelectorAll<HTMLElement>('.slot');
		if (
			dots.length < 2 ||
			track.getBoundingClientRect().width <= frame.getBoundingClientRect().width + 1
		) {
			dotsWidth = undefined;
			return;
		}
		const at = (dot: HTMLElement) => dot.getBoundingClientRect().left;
		const pitch = Math.abs(at(dots[1]) - at(dots[0]));
		const around = track.getBoundingClientRect().width - dots.length * pitch;
		const count = 1.8 * parseFloat(getComputedStyle(frame).fontSize);
		const whole = Math.floor((frame.clientWidth - count - around) / pitch);
		dotsWidth = Math.max(1, whole) * pitch + around;
	}

	function measure() {
		if (!scroller) return;
		const bounds = scroller.getBoundingClientRect();
		const flipped = rtl();
		hidden = [...scroller.querySelectorAll<HTMLElement>('.dot')].filter((dot) => {
			const rect = dot.getBoundingClientRect();
			return flipped ? rect.left >= bounds.right : rect.right <= bounds.left;
		}).length;
	}

	/** Whether the player has left the strip at its newest end, rather than scrolled back. */
	let atNewest = true;

	// Scrolling right to left runs scrollLeft from 0 down to negative values,
	// so distances are taken whole.
	function onscroll() {
		if (!scroller) return;
		atNewest = Math.abs(scroller.scrollLeft) + scroller.clientWidth >= scroller.scrollWidth - 2;
		measure();
	}

	async function showNewest() {
		fit();
		await tick();
		scroller?.scrollTo({ left: rtl() ? -scroller.scrollWidth : scroller.scrollWidth });
		atNewest = true;
		measure();
	}

	// A new dot brings the strip to the newest end.
	$effect(() => {
		void entries.length;
		void pending;
		tick().then(showNewest);
	});
	// A resize of the strip or of the dots in it, as fonts and the page around
	// it settle, keeps the newest end in view only for a player who hasn't
	// scrolled back to look at older dots.
	$effect(() => {
		if (!frame || !track) return;
		const observer = new ResizeObserver(() => {
			if (atNewest) {
				showNewest();
			} else {
				fit();
				tick().then(measure);
			}
		});
		observer.observe(frame);
		observer.observe(track);
		return () => observer.disconnect();
	});

	function open(index: number | undefined) {
		if (recap.locked) return;
		lastOpened = index;
		recap.view(index);
	}

	// Closing the open slide unmounts what had focus; hand it back to the dot
	// that opened it.
	let lastOpened: number | undefined;
	let wasViewing: number | undefined;
	$effect(() => {
		const viewing = recap.viewing;
		if (viewing === undefined && wasViewing !== undefined && lastOpened !== undefined) {
			const index = lastOpened;
			tick().then(() => {
				if (document.activeElement === document.body || document.activeElement === null) {
					scroller?.querySelector<HTMLElement>(`[data-index="${index}"] button`)?.focus();
				}
			});
		}
		wasViewing = viewing;
	});

	let latest = $derived(entries.at(-1)?.index);

	/** The dot the arrow keys last stepped to, which keeps the group's one Tab stop. */
	let focused = $state<number>();

	/** The one dot the Tab key lands on: the last one focused, the open slide, or the newest. */
	let stop = $derived(
		entries.some((entry) => entry.index === focused) ? focused : (recap.viewing ?? latest)
	);

	function onfocusin(event: FocusEvent) {
		const slot = (event.target as HTMLElement).closest<HTMLElement>('[data-index]');
		if (slot) focused = Number(slot.dataset.index);
	}

	/** Arrow keys step between dots in reading order, Home and End jump to the ends. */
	function onkeydown(event: KeyboardEvent) {
		if (!scroller) return;
		const dots = [...scroller.querySelectorAll<HTMLElement>('button.dot')];
		const at = dots.indexOf(document.activeElement as HTMLElement);
		if (at === -1) return;
		const forward = rtl() ? 'ArrowLeft' : 'ArrowRight';
		const back = rtl() ? 'ArrowRight' : 'ArrowLeft';
		const to =
			event.key === forward
				? Math.min(at + 1, dots.length - 1)
				: event.key === back
					? Math.max(at - 1, 0)
					: event.key === 'Home'
						? 0
						: event.key === 'End'
							? dots.length - 1
							: undefined;
		if (to === undefined) return;
		event.preventDefault();
		dots[to]?.focus();
	}

	function label(number: number, verdict: RecapVerdict) {
		return `${m.question_number({ number })}: ${verdictLabel(verdict)}`;
	}
</script>

{#if entries.length > 0 || pending !== undefined}
	<div class="row">
		<nav class="pill" class:locked={recap.locked} class:celebrate aria-label={m.recap()}>
			<!-- Nothing to open until a question finishes, so no button to press. -->
			{#if latest === undefined}
				<span class="title">
					<History />
					{m.recap()}
				</span>
			{:else}
				<button
					type="button"
					class="title"
					aria-disabled={recap.locked}
					onclick={() => open(recap.viewing === latest ? undefined : latest)}
				>
					<History />
					{m.recap()}
				</button>
			{/if}
			<!-- The count keeps its place while the player looks back at older dots,
			     so scrolling never changes the strip's width. -->
			<div
				class="frame"
				bind:this={frame}
				style:--slots={entries.length + (pending === undefined ? 0 : 1)}
			>
				{#if dotsWidth !== undefined}
					<span class="more" dir="ltr">{hidden > 0 ? `+${hidden}` : ''}</span>
				{/if}
			<div
				class="dots"
				style:width={dotsWidth === undefined ? undefined : `${dotsWidth}px`}
				role="toolbar"
				tabindex="-1"
				aria-label={m.your_answers()}
				bind:this={scroller}
				{onscroll}
				{onkeydown}
				{onfocusin}
			>
				<div
					class="track"
					bind:this={track}
					style:--join="{celebration.join}ms"
					style:--join-for="{celebration.joinFor}ms"
				>
				{#if streak}
					<span
						class="band"
						style:--first={streak.start}
						style:--span={entries.length + 1 - streak.start}
					></span>
				{/if}
				{#each entries as entry (entry.index)}
					<span class="slot" data-index={entry.index}>
						<RecapDot
							verdict={entry.verdict}
							label={label(entry.number, entry.verdict)}
							selected={recap.viewing === entry.index}
							disabled={recap.locked}
							tabindex={entry.index === stop ? 0 : -1}
							onclick={() => open(recap.viewing === entry.index ? undefined : entry.index)}
						/>
					</span>
				{/each}
				{#if pending !== undefined}
					<span class="slot">
						<RecapDot
							verdict={pending}
							label={`${m.this_question()}: ${verdictLabel(pending)}`}
							current
						/>
						<!-- Celebrated, it fills in over the dashed ring once the colour is out. -->
						{#if celebrate}
							<span class="filled" style:--fill="{celebration.fill}ms" aria-hidden="true">
								<RecapDot verdict={pending} label={verdictLabel(pending)} />
							</span>
						{/if}
					</span>
				{/if}
				</div>
			</div>
			</div>
			<!-- Said in words, not just by dimming, and kept at full strength so it
			     reads while the rest of the pill steps back. -->
			{#if recap.locked}
				<span class="locked-note">
					<Lock aria-hidden="true" />
					{m.recap_answer_first()}
				</span>
			{/if}
		</nav>
		<!-- The dots already say each verdict; the count adds nothing to read out. -->
		{#if streak}
			<span
				class="streak"
				aria-hidden="true"
				style:--chip="{celebration.chip}ms"
				style:--roll="{celebration.join + celebration.joinFor}ms"
			>
				<LocalFireDepartment />
				<span class="count">
					<span class="old">{formatNumber(streak.count - 1)}</span>
					<span class="new">{formatNumber(streak.count)}</span>
				</span>
			</span>
		{/if}
	</div>
{/if}

<style>
	/* Takes the page's width and never asks for more: however many dots a long
	   game gathers, they scroll inside the pill rather than widening the page. */
	.row {
		display: flex;
		align-items: center;
		gap: 0.5em;
		padding: 0.2em 0.5em 0.35em;
		min-width: 0;
		contain: inline-size;
	}

	.pill {
		flex: 0 1 auto;
		display: flex;
		align-items: center;
		/* With the room the dots keep around themselves, the label is as far from
		   the first dot as the dots are from each other, and the last dot has as
		   much room beside it as above and below. */
		gap: 0.05em;
		min-width: 0;
		max-width: 100%;
		padding-inline-start: 0.25em;
		border: 1px solid var(--outline);
		border-radius: 999px;
	}

	/* Celebrated, the screen behind floods with colour, so the pill fills with
	   the surface to keep its dots on their usual ground. Its outline fades
	   into the fill. */
	.pill.celebrate {
		background: var(--surface);
		color: var(--on-surface);
		animation: unline 240ms 60ms both;
	}

	@keyframes unline {
		to {
			border-color: var(--surface);
		}
	}

	.pill > :global(*) {
		transition: opacity 200ms;
	}

	.pill.locked > :not(.locked-note) {
		opacity: 0.45;
	}

	.locked-note {
		flex: none;
		display: inline-flex;
		align-items: center;
		/* The lock is drawn narrower in its box than the clock beside "Recap", so
		   both gaps around it are smaller to look the same. */
		gap: 0.2em;
		margin-inline: 0.15em 0.8em;
		font-size: 0.8em;
		font-weight: 700;
	}

	.locked-note :global(svg) {
		width: 1.2em;
		height: 1.2em;
	}

	.title {
		flex: none;
		display: inline-flex;
		align-items: center;
		gap: 0.25em;
		align-self: stretch;
		padding: 0 0.35em;
		border: none;
		border-radius: 999px;
		background: none;
		color: inherit;
		font: inherit;
		font-size: 0.8em;
		font-weight: 700;
		cursor: pointer;
	}

	span.title {
		cursor: default;
	}

	.title[aria-disabled='true'] {
		cursor: not-allowed;
	}

	.title :global(svg) {
		width: 1.2em;
		height: 1.2em;
	}

	.dots {
		flex: none;
		max-width: 100%;
		overflow-x: auto;
		scrollbar-width: none;
		/* Comes to rest on whole dots. */
		scroll-snap-type: x mandatory;
		scroll-padding-inline: var(--room);
	}

	/* As wide as all of its dots, or as much of that as the screen has. */
	.frame {
		--dot-size: 1.15em;
		--gap: 0.6em;
		/* For the ring around a selected dot and for each dot's hit area, which the
		   scroller would clip. Half the gap, so no neighbour shows in it. */
		--room: 0.3em;
		--dot-reach: 0.3em;
		display: flex;
		align-items: center;
		justify-content: flex-end;
		width: calc(var(--slots) * (var(--dot-size) + var(--gap)) - var(--gap) + 2 * var(--room));
		min-width: 0;
	}

	.track {
		position: relative;
		display: flex;
		gap: var(--gap);
		width: max-content;
		padding: var(--room);
	}

	.slot {
		position: relative;
		display: inline-flex;
		border-radius: 50%;
		scroll-snap-align: start;
	}

	.filled {
		position: absolute;
		inset: 0;
		display: inline-flex;
		animation: fill 350ms var(--fill) var(--ease-pop) both;
	}

	/* Behind the run of right answers, a little proud of the dots, joining
	   them up from the first to this one. Clipped rather than scaled as it
	   grows, so its round ends stay round. */
	.band {
		--proud: 0.18em;
		--first-dot: calc(100% - var(--dot-size) - 2 * var(--proud));
		position: absolute;
		top: calc(var(--room) - var(--proud));
		inset-inline-start: calc(var(--room) + var(--first) * (var(--dot-size) + var(--gap)) - var(--proud));
		width: calc(var(--span) * var(--dot-size) + (var(--span) - 1) * var(--gap) + 2 * var(--proud));
		height: calc(var(--dot-size) + 2 * var(--proud));
		border-radius: 999px;
		background: var(--reward);
		animation: join var(--join-for) var(--join) var(--ease-out) both;
	}

	.band:dir(rtl) {
		animation-name: join-rtl;
	}

	/* PointsBadge's reward chip, beside the pill. */
	.streak {
		flex: none;
		display: inline-flex;
		align-items: center;
		gap: 0.15em;
		padding-block: 0.2em;
		padding-inline: 0.4em 0.6em;
		border-radius: 999em;
		background: var(--reward);
		color: var(--on-reward);
		font-family: var(--alternative-font);
		font-size: 0.85em;
		font-weight: 800;
		box-shadow:
			0 0.2em 0 var(--reward-edge),
			0 0.4em 0.8em -0.2em rgb(0 0 0 / 0.4);
		animation: pop 380ms var(--chip) var(--ease-pop) both;
	}

	.streak :global(svg) {
		width: 1.1em;
		height: 1.1em;
	}

	/* The old count slides up and out as the new one slides up in. */
	.count {
		display: inline-grid;
		overflow: hidden;
		height: 1.15em;
		line-height: 1.15;
		font-variant-numeric: tabular-nums;
	}

	.old,
	.new {
		grid-area: 1 / 1;
	}

	.old {
		animation: out 300ms var(--roll) var(--ease-out) both;
	}

	.new {
		animation: in 300ms var(--roll) var(--ease-out) both;
	}

	@keyframes fill {
		from {
			opacity: 0;
			transform: scale(0.5);
		}
	}

	/* Rings the first dot, then reaches along to the whole run. */
	@keyframes join {
		0% {
			opacity: 0;
			clip-path: inset(0 var(--first-dot) 0 0 round 999px);
		}
		20% {
			opacity: 1;
			clip-path: inset(0 var(--first-dot) 0 0 round 999px);
		}
		100% {
			opacity: 1;
			clip-path: inset(0 0 0 0 round 999px);
		}
	}

	@keyframes join-rtl {
		0% {
			opacity: 0;
			clip-path: inset(0 0 0 var(--first-dot) round 999px);
		}
		20% {
			opacity: 1;
			clip-path: inset(0 0 0 var(--first-dot) round 999px);
		}
		100% {
			opacity: 1;
			clip-path: inset(0 0 0 0 round 999px);
		}
	}

	@keyframes pop {
		from {
			transform: scale(0);
		}
	}

	@keyframes out {
		to {
			transform: translateY(-100%);
		}
	}

	@keyframes in {
		from {
			transform: translateY(100%);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.pill.celebrate {
			animation: none;
			border-color: var(--surface);
		}

		.filled,
		.band,
		.streak,
		.new {
			animation: none;
		}

		.old {
			display: none;
		}
	}

	.more {
		flex: 1;
		min-width: 0;
		text-align: center;
		font-size: 0.7em;
		font-variant-numeric: tabular-nums;
		font-weight: 700;
		color: var(--on-surface-variant);
	}

	/* On a wide screen the game sits in the middle; so does the strip, rather
	   than stranded in a corner. */
	@media (width > 50em) {
		.row {
			justify-content: center;
		}
	}
</style>
