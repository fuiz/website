<script module lang="ts">
	/** Seen once, it is simply there on coming back to the page */
	let seen = false;
</script>

<script lang="ts">
	import { onMount } from 'svelte';
	import { prefersReducedMotion } from 'svelte/motion';
	import { formatNumber } from '$lib/numbers';
	import * as m from '$lib/paraglide/messages.js';
	import { theme } from '$lib/ui/theme.svelte';
	import { inView } from './inView';
	import ShowcaseText from './ShowcaseText.svelte';
	import { sharpCanvas } from './sharpCanvas';

	// The player limit as exactly `count` dots, one per player, in a plain grid
	// beside the words. They start as faint empty seats and fill one at a time,
	// in no particular order, the way a lobby fills as players join.
	let { count }: { count: number } = $props();

	const formatted = $derived(formatNumber(count));

	const COLUMNS = 40;
	const FILL_MS = 1200;

	let rows = $derived(Math.ceil(count / COLUMNS));

	// Which seat each player takes: a fixed shuffle, so it looks random but is
	// the same on every visit.
	let order = $derived.by(() => {
		const seats = Array.from({ length: count }, (_, i) => i);
		let seed = 7;
		for (let i = count - 1; i > 0; i--) {
			seed = (seed * 16807) % 2147483647;
			const j = seed % (i + 1);
			[seats[i], seats[j]] = [seats[j], seats[i]];
		}
		return seats;
	});

	// The seat taken by each player in order of arrival: the inverse of `order`.
	let seatAt = $derived.by(() => {
		const seats: number[] = [];
		for (const [seat, rank] of order.entries()) seats[rank] = seat;
		return seats;
	});

	let canvas = $state<HTMLCanvasElement>();
	let filled = 0;
	let started = false;
	let frame: number | undefined;
	/** Read on each full redraw (so a theme switch is picked up), not on every frame */
	let colors = { empty: '', taken: '' };

	function dot(context: CanvasRenderingContext2D, seat: number, pitch: number) {
		context.beginPath();
		context.arc(
			((seat % COLUMNS) + 0.5) * pitch,
			(Math.floor(seat / COLUMNS) + 0.5) * pitch,
			pitch * 0.3,
			0,
			Math.PI * 2
		);
		context.fill();
	}

	/** Every seat, empty or taken: on first show and whenever the canvas is resized */
	function draw() {
		const context = canvas?.getContext('2d');
		if (!canvas || !context) return;
		const style = getComputedStyle(canvas);
		colors = { empty: style.getPropertyValue('--on-surface').trim(), taken: style.color };
		const pitch = canvas.width / COLUMNS;

		context.clearRect(0, 0, canvas.width, canvas.height);
		context.globalAlpha = 0.13;
		context.fillStyle = colors.empty;
		for (let seat = 0; seat < count; seat++) if (order[seat] >= filled) dot(context, seat, pitch);
		context.globalAlpha = 1;
		context.fillStyle = colors.taken;
		for (let rank = 0; rank < filled; rank++) dot(context, seatAt[rank], pitch);
	}

	/** Only the seats taken since the last frame, over their empty dots */
	function fill(from: number, to: number) {
		const context = canvas?.getContext('2d');
		if (!canvas || !context) return;
		const pitch = canvas.width / COLUMNS;
		context.fillStyle = colors.taken;
		for (let rank = from; rank < to; rank++) dot(context, seatAt[rank], pitch);
	}

	function onVisible(visible: boolean) {
		if (!visible || started) return;
		started = true;
		if (prefersReducedMotion.current || seen) return;
		seen = true;
		const begin = performance.now();
		frame = requestAnimationFrame(function step(now) {
			const t = Math.min(1, (now - begin) / FILL_MS);
			const next = Math.round((1 - (1 - t) ** 2) * count);
			fill(filled, next);
			filled = next;
			frame = t < 1 ? requestAnimationFrame(step) : undefined;
		});
	}

	// The dots are drawn, not styled, so they only follow a change of theme when drawn again.
	$effect(() => {
		void theme.current;
		draw();
	});

	onMount(() => {
		if (!canvas) return;
		// With reduced motion every seat is taken from the start.
		if (prefersReducedMotion.current || seen) filled = count;
		const stopSizing = sharpCanvas(canvas, draw);
		return () => {
			stopSizing();
			if (frame !== undefined) cancelAnimationFrame(frame);
		};
	});
</script>

<section class="players">
	<ShowcaseText
		title={m.max_players({ count: formatted })}
		description={m.max_players_desc()}
	/>
	<div class="scene">
		<canvas
			bind:this={canvas}
			style:--columns={COLUMNS}
			style:--rows={rows}
			aria-hidden="true"
			{@attach inView(onVisible, 0.4)}
		></canvas>
	</div>
</section>

<style>
	.players {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		align-items: center;
		gap: 3em;
		max-width: 64em;
		margin: auto;
		padding: 5em 1.5em;
	}

	@media (width <= 50em) {
		.players {
			grid-template-columns: minmax(0, 1fr);
			padding-block: 4em;
		}
	}

	.scene {
		display: flex;
		justify-content: center;
	}

	canvas {
		display: block;
		width: min(100%, 26em);
		aspect-ratio: var(--columns) / var(--rows);
		/* The colour of a taken seat, read by the drawing code. Nudged towards
		   the text colour so it deepens on a light page and brightens on a dark
		   one. */
		color: color-mix(in srgb, var(--btn-bg-5) 78%, var(--on-surface));
	}
</style>
