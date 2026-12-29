<script lang="ts">
	import { getImageInfo } from '$lib/media/imageInfo';
	import MediaFallback from '$lib/media/MediaFallback.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { isPinOnTarget, middleOf } from '$lib/question-types/pin/shared/correctness';
	import type { Media, PinPoint, PinShape, PinTool } from '$lib/types';
	import BrokenImageOutline from '~icons/material-symbols/broken-image-outline';
	import LocationOn from '~icons/material-symbols/location-on';

	/**
	 * The pinnable image, shared by the editor (drawing the correct area), the
	 * player (dropping a pin) and the host (showing where everyone pinned).
	 *
	 * Everything is positioned in the image's own normalised `0..1` space, so the
	 * same coordinates render identically on a phone and a projector. The target
	 * is drawn into an SVG overlay with `viewBox="0 0 1 1"`, which maps that space
	 * onto the picture exactly, with no aspect-ratio bookkeeping anywhere.
	 */
	let {
		media,
		pins = [],
		shape = undefined,
		myPin = undefined,
		interactive = false,
		showShape = false,
		hug = false,
		tool = undefined,
		onpick,
		ondraw
	}: {
		media: Media | undefined;
		/** Everyone else's pins, drawn as translucent dots. */
		pins?: PinPoint[];
		/** The region that earns points, when the slide has one. */
		shape?: PinShape | undefined;
		/** This viewer's own pin, drawn prominently. */
		myPin?: PinPoint | undefined;
		/** Whether tapping the image places `myPin`. */
		interactive?: boolean;
		/** Whether to reveal the target. */
		showShape?: boolean;
		/**
		 * Take only the height the picture needs, up to `--board-max-height`,
		 * rather than filling the parent.
		 */
		hug?: boolean;
		/** When set, dragging on the image draws a new target of this kind. */
		tool?: PinTool | undefined;
		/** `undefined` takes the pin away again, when a touch turns out to be a zoom. */
		onpick?: (point: PinPoint | undefined) => void;
		ondraw?: (shape: PinShape) => void;
	} = $props();

	let info = $derived(media ? getImageInfo(media) : undefined);

	// The rendered box, so a pointer position in client pixels becomes a
	// normalised point.
	let frame = $state<HTMLElement>();

	/**
	 * The frame is sized to the largest box of the picture's shape that fits the
	 * board, which is what lets the SVG overlay sit exactly on it.
	 *
	 * CSS alone can't do this here. `max-height: 100%` on the image resolves
	 * against the frame, whose height comes from the image, so the browser treats
	 * it as `none` and `overflow: hidden` crops the picture. `aspect-ratio` on
	 * the frame doesn't help either: a clamped height never feeds back into an
	 * explicit width, so the box just goes out of shape.
	 */
	let board = $state<HTMLElement>();
	let boardBox = $state({ width: 0, height: 0 });
	let imageEl = $state<HTMLImageElement>();
	let natural = $state({ width: 0, height: 0 });

	/** A hugging board is as tall as its picture, so only its limit says what fits. */
	function heightLimit(element: HTMLElement, height: number) {
		return hug ? Number.parseFloat(getComputedStyle(element).maxHeight) || 0 : height;
	}

	$effect(() => {
		const element = board;
		if (!element) return;
		// Read once up front: a ResizeObserver only reports on a later frame, and
		// a backgrounded tab may not be given one for a long time.
		const box = element.getBoundingClientRect();
		boardBox = { width: box.width, height: heightLimit(element, box.height) };

		const observer = new ResizeObserver(([entry]) => {
			boardBox = {
				width: entry.contentRect.width,
				height: heightLimit(element, entry.contentRect.height)
			};
		});
		observer.observe(element);
		return () => observer.disconnect();
	});

	$effect(() => {
		// A data URL decodes synchronously, so the element is often `complete`
		// before `load` could ever fire, so read it directly and let the event
		// handler cover pictures that are still downloading.
		const source = info?.src;
		const image = imageEl;
		if (!image) return;
		if (image.currentSrc && image.currentSrc !== source) natural = { width: 0, height: 0 };
		measure(image);
	});

	function measure(image: HTMLImageElement | undefined) {
		if (image?.naturalWidth) {
			natural = { width: image.naturalWidth, height: image.naturalHeight };
		}
	}

	/** The picture that couldn't be loaded, until it is after all. */
	let failed = $state<string>();
	let broken = $derived(info !== undefined && failed === info.src);

	/** Without the picture there is no telling what a spot on it would be. */
	let placeable = $derived(interactive && !broken);

	const RETRIES = 8;
	let tries = { src: '', count: 0 };

	/** A picture lost to a bad connection is asked for again: without it there is no answering. */
	function lost(image: HTMLImageElement, src: string) {
		failed = src;
		if (src.startsWith('data:')) return;
		if (tries.src !== src) tries = { src, count: 0 };
		if (tries.count++ >= RETRIES) return;
		setTimeout(() => {
			// biome-ignore lint/correctness/noSelfAssign: setting it again is what loads it again
			if (image.isConnected && failed === src) image.src = image.src;
		}, 500 * tries.count);
	}

	/** `undefined` until both boxes are known; the image sizes itself until then. */
	let fitted = $derived.by(() => {
		if (natural.width <= 0 || natural.height <= 0 || boardBox.width <= 0) return undefined;
		// A parent that hasn't committed to a height only constrains the width.
		const scale =
			boardBox.height > 0
				? Math.min(boardBox.width / natural.width, boardBox.height / natural.height)
				: boardBox.width / natural.width;
		return { width: natural.width * scale, height: natural.height * scale };
	});

	// The shape being dragged out right now, previewed until the pointer lifts.
	let draft = $state<PinShape | undefined>(undefined);
	let dragStart: PinPoint | undefined;

	let drawing = $derived(tool !== undefined);
	let visibleShape = $derived(draft ?? (showShape ? shape : undefined));

	function pointFrom(clientX: number, clientY: number): PinPoint | undefined {
		const rect = frame?.getBoundingClientRect();
		if (!rect || rect.width === 0 || rect.height === 0) return undefined;
		return {
			x: Math.min(1, Math.max(0, (clientX - rect.left) / rect.width)),
			y: Math.min(1, Math.max(0, (clientY - rect.top) / rect.height))
		};
	}

	/** Builds the shape spanning `from`..`to` for the active tool. */
	function shapeBetween(from: PinPoint, to: PinPoint): PinShape {
		if (tool === 'Rectangle') {
			return {
				Rectangle: { x: from.x, y: from.y, width: to.x - from.x, height: to.y - from.y }
			};
		}
		return {
			Ellipse: {
				center: { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 },
				radius_x: Math.abs(to.x - from.x) / 2,
				radius_y: Math.abs(to.y - from.y) / 2
			}
		};
	}

	// A trace samples the pointer densely; keeping every sample would ship
	// thousands of points, so only meaningful movement is recorded.
	const TRACE_SPACING = 0.012;

	function extendTrace(point: PinPoint) {
		if (draft && 'Polygon' in draft) {
			const points = draft.Polygon.points;
			const last = points[points.length - 1];
			const far = Math.hypot(point.x - last.x, point.y - last.y) >= TRACE_SPACING;
			if (far) draft = { Polygon: { points: [...points, point] } };
		} else {
			draft = { Polygon: { points: [point] } };
		}
	}

	function handlePointerDown(event: PointerEvent) {
		if (drawing) {
			// Neither a second finger nor the right button draws, and two fingers were no drag at all
			if (!event.isPrimary) {
				dragStart = undefined;
				draft = undefined;
			}
			if (!event.isPrimary || event.button !== 0) return;
			const point = pointFrom(event.clientX, event.clientY);
			if (!point) return;
			event.preventDefault();
			// Capture keeps the drag alive when the pointer leaves the picture.
			// Some browsers reject a capture request for a pointer they no longer
			// consider active; the drag still works without it.
			try {
				(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
			} catch {
				/* drawing continues via the element's own move events */
			}
			dragStart = point;
			draft = tool === 'Polygon' ? { Polygon: { points: [point] } } : shapeBetween(point, point);
			return;
		}
		if (!placeable || event.button !== 0) return;
		// A second finger is there to zoom in, so the first one wasn't placing the pin.
		if (!event.isPrimary) {
			undoPlacing();
			return;
		}
		const point = pointFrom(event.clientX, event.clientY);
		if (!point) return;
		placing = { pointer: event.pointerId, before: myPin, held: heldBy(event) };
		try {
			(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
		} catch {
			/* the pin is placed all the same */
		}
		if (!placing.held) onpick?.(point);
	}

	/** The pin under the finger, and where it was before, for a touch that becomes a zoom. */
	let placing:
		| { pointer: number; before: PinPoint | undefined; held: Held | undefined }
		| undefined;

	/** Where a pin was taken by its head: how far its tip is from the finger, and where that was. */
	type Held = { x: number; y: number; startX: number; startY: number; moved: boolean };

	/** How far a finger strays, in pixels, without dragging anything. */
	const STRAY = 6;

	let mine = $state<HTMLElement>();

	/**
	 * A pin dragged by its head keeps its tip in sight, where a finger on the spot itself would
	 * cover it. A tap there still moves the pin to the tap.
	 */
	function heldBy(event: PointerEvent): Held | undefined {
		const head = mine?.getBoundingClientRect();
		const box = frame?.getBoundingClientRect();
		if (!head || !box || !myPin) return undefined;
		const { clientX, clientY } = event;
		const on =
			clientX >= head.left &&
			clientX <= head.right &&
			clientY >= head.top &&
			clientY <= head.bottom;
		if (!on) return undefined;
		return {
			x: box.left + myPin.x * box.width - clientX,
			y: box.top + myPin.y * box.height - clientY,
			startX: clientX,
			startY: clientY,
			moved: false
		};
	}

	function undoPlacing() {
		if (!placing) return;
		const { before } = placing;
		placing = undefined;
		onpick?.(before);
	}

	function handlePointerMove(event: PointerEvent) {
		if (placing?.pointer === event.pointerId) {
			const { held } = placing;
			if (held && !held.moved) {
				const far = Math.hypot(event.clientX - held.startX, event.clientY - held.startY);
				if (far < STRAY) return;
				held.moved = true;
			}
			const point = pointFrom(event.clientX + (held?.x ?? 0), event.clientY + (held?.y ?? 0));
			if (point) onpick?.(point);
			return;
		}
		if (!drawing || !dragStart) return;
		const point = pointFrom(event.clientX, event.clientY);
		if (!point) return;
		if (tool === 'Polygon') {
			extendTrace(point);
		} else {
			draft = shapeBetween(dragStart, point);
		}
	}

	function handlePointerUp(event?: PointerEvent) {
		if (event && placing?.held && !placing.held.moved && placing.pointer === event.pointerId) {
			const point = pointFrom(event.clientX, event.clientY);
			if (point) onpick?.(point);
		}
		placing = undefined;
		if (!drawing || !dragStart) return;
		dragStart = undefined;
		const finished = draft;
		draft = undefined;
		// A tap rather than a drag leaves nothing worth keeping.
		if (finished && !isEmpty(finished)) ondraw?.(finished);
	}

	function handlePointerCancel() {
		undoPlacing();
		handlePointerUp();
	}

	function isEmpty(candidate: PinShape): boolean {
		if ('Rectangle' in candidate) {
			return (
				Math.abs(candidate.Rectangle.width) < 0.01 || Math.abs(candidate.Rectangle.height) < 0.01
			);
		}
		if ('Ellipse' in candidate) {
			return candidate.Ellipse.radius_x < 0.005 || candidate.Ellipse.radius_y < 0.005;
		}
		return candidate.Polygon.points.length < 3;
	}

	// Keyboard users nudge a pin around the board rather than tapping it.
	const NUDGE = 0.02;

	function handleKeydown(event: KeyboardEvent) {
		if (!placeable) return;
		const current = myPin ?? { x: 0.5, y: 0.5 };
		const moves: Record<string, PinPoint> = {
			ArrowLeft: { x: current.x - NUDGE, y: current.y },
			ArrowRight: { x: current.x + NUDGE, y: current.y },
			ArrowUp: { x: current.x, y: current.y - NUDGE },
			ArrowDown: { x: current.x, y: current.y + NUDGE }
		};
		const next = moves[event.key];
		if (next) {
			event.preventDefault();
			onpick?.({ x: Math.min(1, Math.max(0, next.x)), y: Math.min(1, Math.max(0, next.y)) });
		} else if (event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
			onpick?.(current);
		}
	}

	// Once the target is revealed, a pin that scored should say so. Reusing the
	// same hit test the server scores with means the picture can never disagree
	// with the tally beside it.
	let scored = $derived(
		showShape && shape !== undefined ? (pin: PinPoint) => isPinOnTarget(pin, shape) : undefined
	);

	const percent = ({ x, y }: PinPoint) => ({ x: Math.round(x * 100), y: Math.round(y * 100) });

	/** The picture with what lies on it, for whoever can't see where that is. */
	let description = $derived(
		[
			info?.alt,
			myPin && m.pin_position(percent(myPin)),
			showShape && shape && m.pin_area_position(percent(middleOf(shape)))
		]
			.filter(Boolean)
			.join('. ')
	);

	let polygonPoints = $derived(
		visibleShape && 'Polygon' in visibleShape
			? visibleShape.Polygon.points.map((p) => `${p.x},${p.y}`).join(' ')
			: ''
	);
</script>

<div class="board" class:hug bind:this={board}>
	{#if info}
		{@const { src, alt } = info}
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<div
			bind:this={frame}
			class="frame"
			data-keep="picture"
			class:interactive={placeable}
			class:drawing
			class:measured={fitted !== undefined}
			role={placeable ? 'application' : 'img'}
			aria-label={placeable
				? [alt, m.pin_place_hint(), m.pin_arrow_keys()].filter(Boolean).join('. ')
				: description}
			tabindex={placeable ? 0 : undefined}
			onpointerdown={handlePointerDown}
			onpointermove={handlePointerMove}
			onpointerup={handlePointerUp}
			onpointercancel={handlePointerCancel}
			onkeydown={handleKeydown}
			style:width={fitted ? `${fitted.width}px` : undefined}
			style:height={fitted ? `${fitted.height}px` : undefined}
		>
			<img
				bind:this={imageEl}
				class:broken
				{src}
				{alt}
				draggable="false"
				onload={() => {
					failed = undefined;
					measure(imageEl);
				}}
				onerror={(event) => lost(event.currentTarget as HTMLImageElement, src)}
			/>
			{#if broken}
				<!-- What it shows, large enough for the room, in place of the browser's tiny mark. -->
				<div class="missing">
					<BrokenImageOutline height="2.5em" width="2.5em" aria-hidden="true" />
					{#if alt}<bdi>{alt}</bdi>{/if}
				</div>
			{/if}

			{#if visibleShape && !broken}
				<!-- The viewBox is the normalised space itself, so no conversion is
				     needed and the outline never distorts with the image. -->
				<svg class="overlay" data-appear="6" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
					{#if 'Rectangle' in visibleShape}
						{@const r = visibleShape.Rectangle}
						<rect
							x={Math.min(r.x, r.x + r.width)}
							y={Math.min(r.y, r.y + r.height)}
							width={Math.abs(r.width)}
							height={Math.abs(r.height)}
							vector-effect="non-scaling-stroke"
						/>
					{:else if 'Ellipse' in visibleShape}
						{@const e = visibleShape.Ellipse}
						<ellipse
							cx={e.center.x}
							cy={e.center.y}
							rx={e.radius_x}
							ry={e.radius_y}
							vector-effect="non-scaling-stroke"
						/>
					{:else}
						<polygon points={polygonPoints} vector-effect="non-scaling-stroke" />
					{/if}
				</svg>
			{/if}

			{#each broken ? [] : pins as pin, i (i)}
				<span
					class="dot"
					data-drop={i}
					class:on-target={scored?.(pin) === true}
					class:missed={scored?.(pin) === false}
					style:--x="{pin.x * 100}%"
					style:--y="{pin.y * 100}%"
				></span>
			{/each}

			{#if myPin && !broken}
				<span bind:this={mine} class="mine" style:--x="{myPin.x * 100}%" style:--y="{myPin.y * 100}%">
					<LocationOn height="1em" width="1em" title={m.your_pin()} />
				</span>
			{/if}
		</div>
	{:else}
		<MediaFallback />
	{/if}
</div>

<style>
	.board {
		height: 100%;
		width: 100%;
		display: flex;
		align-items: center;
		justify-content: center;
		min-height: 0;
	}

	.board.hug {
		height: auto;
		max-height: var(--board-max-height, none);
	}

	.frame {
		position: relative;
		display: inline-block;
		max-height: 100%;
		max-width: 100%;
		line-height: 0;
		border-radius: 0.5em;
		touch-action: none;
	}

	/* Two fingers still zoom in, for a small spot on a phone. */
	.frame.interactive {
		touch-action: pinch-zoom;
	}

	/* Once both boxes are known the frame *is* the picture, at the size that
	   fits, so the overlay lines up and nothing is cropped. */
	.frame.measured {
		display: block;
	}

	.frame.interactive,
	.frame.drawing {
		cursor: crosshair;
	}

	.frame.interactive:focus-visible {
		outline: 3px solid var(--primary-ink);
		outline-offset: 2px;
	}

	img {
		display: block;
		/* Before measurement the picture sizes the frame around itself. */
		max-width: 100%;
		max-height: 100%;
		width: auto;
		height: auto;
		user-select: none;
		-webkit-user-drag: none;
		/* Rounded here, as rounding the frame would cut off pins near the top. */
		border-radius: inherit;
	}

	img.broken {
		display: none;
	}

	/* As a missing picture looks everywhere else. */
	.missing {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.3em;
		padding: 0.5em;
		font-size: 1.2em;
		line-height: normal;
		text-align: center;
		text-wrap: balance;
		overflow-wrap: anywhere;
		color: var(--on-surface-variant);
	}

	/* Afterwards the frame is already the picture's shape, so filling it neither
	   crops nor letterboxes. */
	.frame.measured img {
		width: 100%;
		height: 100%;
	}

	.overlay {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		pointer-events: none;
		/* A soft white halo, so the outline stays legible wherever it lands;
		   a bare coloured line disappears against a photo of a similar hue.
		   Applied to the whole overlay rather than per-shape so it survives the
		   viewBox's non-uniform scale. */
		filter: drop-shadow(0 0 1px rgba(255, 255, 255, 0.9))
			drop-shadow(0 0 2px rgba(255, 255, 255, 0.6));
	}

	.overlay :global(rect),
	.overlay :global(ellipse),
	.overlay :global(polygon) {
		fill: color-mix(in srgb, var(--primary) 25%, transparent);
		stroke: var(--primary);
		stroke-width: 3px;
		stroke-linejoin: round;
	}

	/* A marker, not a dot: a spot on a picture is something you point at, and the
	   teardrop says which exact pixel was meant. Same construction as the pin
	   slide's announcement glyph: a square with one square corner, turned so
	   that corner points down.
	   `translate`/`rotate` rather than `transform`, so the 0.5 + sqrt(2)/2 lift that
	   lands the point on the spot survives anything animating `transform`. */
	.dot {
		position: absolute;
		left: var(--x);
		top: var(--y);
		width: 1.1em;
		height: 1.1em;
		translate: -50% -120.7%;
		rotate: -45deg;
		border-radius: 50% 50% 50% 0;
		background: color-mix(in srgb, var(--on-surface) 65%, transparent);
		border: 0.1em solid rgba(255, 255, 255, 0.9);
		box-sizing: border-box;
		box-shadow: 0 0.1em 0.2em rgba(0, 0, 0, 0.3);
		pointer-events: none;
	}

	.dot::after {
		content: '';
		position: absolute;
		inset: 28%;
		border-radius: 50%;
		background: var(--surface);
	}

	/* A pin that scored takes the answer's colour and sits above the rest; one
	   that missed steps back, the same way a wrong answer fades in the
	   multiple-choice statistics. */
	.dot.on-target {
		background: var(--correct);
		width: 1.35em;
		height: 1.35em;
		z-index: 1;
	}

	.dot.missed {
		background: color-mix(in srgb, var(--on-surface) 45%, transparent);
		opacity: 0.55;
	}

	.mine {
		position: absolute;
		left: var(--x);
		top: var(--y);
		/* The teardrop marker points at its tip, not its middle. */
		transform: translate(-50%, -100%);
		font-size: 2.2em;
		color: var(--primary);
		filter: drop-shadow(0 0.06em 0.08em rgba(0, 0, 0, 0.45));
		pointer-events: none;
	}
</style>
