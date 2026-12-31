<script lang="ts">
	import { browser } from '$app/environment';
	import { getImageInfo } from '$lib/media/imageInfo';
	import MediaFallback from '$lib/media/MediaFallback.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { isPinOnTarget, middleOf } from '$lib/question-types/pin/shared/correctness';
	import {
		boxOf,
		type Corner,
		moveShape,
		pullCorner
	} from '$lib/question-types/pin/shared/moveShape';
	import type { Media, PinPoint, PinShape, PinTool } from '$lib/types';
	import BrokenImageOutline from '~icons/ui/broken-picture';

	/**
	 * The pinnable image, shared by the editor (drawing the correct area), the
	 * player (dropping a pin) and the host (showing where everyone pinned).
	 *
	 * Everything is positioned in the image's own normalised `0..1` space, so the
	 * same coordinates render identically on a phone and a projector. The target
	 * is drawn into an SVG overlay with `viewBox="0 0 1 1"`, which maps that space
	 * onto the picture exactly, with no aspect-ratio bookkeeping anywhere. It is left
	 * as it is and the rest of the picture darkened, so what was asked for can be seen.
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
		media: Media | null | undefined;
		/** Everyone else's pins. */
		pins?: PinPoint[];
		/** The region that earns points, when the slide has one. */
		shape?: PinShape | null;
		/** This viewer's own pin, drawn prominently. */
		myPin?: PinPoint | null;
		/** Whether tapping the image places `myPin`. */
		interactive?: boolean;
		/** Whether to reveal the target. */
		showShape?: boolean;
		/**
		 * Take only the height the picture needs, up to `--board-max-height`,
		 * rather than filling the parent.
		 */
		hug?: boolean;
		/**
		 * When set, the target can be worked on: dragged to another place, pulled by a corner, or
		 * drawn anew as this kind anywhere else on the picture.
		 */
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

	let drawing = $derived(tool !== undefined);

	// The shape being dragged out right now, previewed until the pointer lifts.
	let draft = $state<PinShape | undefined>(undefined);
	let dragStart: PinPoint | undefined;

	/** The target being moved, or pulled by a corner, as it was when that began */
	let adjusting: { shape: PinShape; corner: Corner | undefined } | undefined;

	/** The corners of the target that is there to be worked on */
	let corners = $derived.by(() => {
		if (!drawing || !showShape || !shape || (draft && !adjusted)) return [];
		const box = boxOf(draft ?? shape);
		return [false, true].flatMap((bottom) =>
			[false, true].map((right) => ({
				right,
				bottom,
				x: box.x + (right ? box.width : 0),
				y: box.y + (bottom ? box.height : 0)
			}))
		);
	});
	/** Whether what is shown is the target on its way, rather than a new one */
	let adjusted = $state(false);

	/** What is under the pointer: a corner of the target, or the target itself */
	function targetAt(event: PointerEvent): { corner?: Corner } | undefined {
		const rect = frame?.getBoundingClientRect();
		const point = pointFrom(event.clientX, event.clientY);
		if (!rect || !point || !drawing || !showShape || !shape) return undefined;
		const middle = middleOf(shape);
		const distance = (to: PinPoint) =>
			Math.hypot((to.x - point.x) * rect.width, (to.y - point.y) * rect.height);
		const reach = event.pointerType === 'mouse' ? 14 : 24;
		const nearest = [...corners].sort((a, b) => distance(a) - distance(b))[0];
		// A small one is all corners, and has to be moved all the same
		if (nearest && distance(nearest) <= reach && distance(nearest) < distance(middle)) {
			return { corner: { right: nearest.right, bottom: nearest.bottom } };
		}
		return isPinOnTarget(point, shape) ? {} : undefined;
	}

	/** What a press here would do, for the mouse */
	let cursor = $state<string>();

	function showCursor(event: PointerEvent) {
		if (!drawing || event.pointerType !== 'mouse' || event.buttons !== 0) return;
		const target = targetAt(event);
		if (!target) cursor = undefined;
		else if (!target.corner) cursor = 'move';
		else cursor = target.corner.right === target.corner.bottom ? 'nwse-resize' : 'nesw-resize';
	}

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
		touched = true;
		if (drawing) {
			// Neither a second finger nor the right button draws, and two fingers were no drag at all
			if (!event.isPrimary) {
				dragStart = undefined;
				draft = undefined;
				adjusting = undefined;
				adjusted = false;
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
			const target = targetAt(event);
			dragStart = point;
			if (target && shape) {
				adjusting = { shape: $state.snapshot(shape), corner: target.corner };
				return;
			}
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
		| { pointer: number; before: PinPoint | null | undefined; held: Held | undefined }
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
		onpick?.(before ?? undefined);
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
		showCursor(event);
		if (!drawing || !dragStart) return;
		const point = pointFrom(event.clientX, event.clientY);
		if (!point) return;
		if (adjusting) {
			const { shape: before, corner } = adjusting;
			const [dx, dy] = [point.x - dragStart.x, point.y - dragStart.y];
			if (corner) {
				const box = boxOf(before);
				// From where the corner was, as it is hardly ever hit right in the middle
				draft = pullCorner(before, corner, {
					x: box.x + (corner.right ? box.width : 0) + dx,
					y: box.y + (corner.bottom ? box.height : 0) + dy
				});
			} else {
				draft = moveShape(before, dx, dy);
			}
			adjusted = true;
			return;
		}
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
		adjusting = undefined;
		adjusted = false;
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
		touched = false;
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

	/** The one shape as a path, whichever kind it is. */
	function outlineOf(area: PinShape): string {
		if ('Rectangle' in area) {
			const { x, y, width, height } = area.Rectangle;
			return `M${x} ${y}h${width}v${height}h${-width}Z`;
		}
		if ('Ellipse' in area) {
			const { center, radius_x: rx, radius_y: ry } = area.Ellipse;
			const half = `a${rx} ${ry} 0 0 1`;
			return `M${center.x - rx} ${center.y}${half} ${2 * rx} 0${half} ${-2 * rx} 0Z`;
		}
		return `M${area.Polygon.points.map(({ x, y }) => `${x} ${y}`).join('L')}Z`;
	}

	let outline = $derived(visibleShape && outlineOf(visibleShape));

	/** The lower ones in front, as they would stand. */
	let standing = $derived([...pins].sort((a, b) => a.y - b.y));

	/** Once it is known what was right, this viewer's own pin says whether it was. */
	let mineScored = $derived(
		myPin && shape && !interactive ? isPinOnTarget(myPin, shape) : undefined
	);

	/**
	 * Whether the picture was last touched rather than reached with the keys. It has the focus
	 * from the start, and on a phone a ring around it would say nothing.
	 */
	let touched = $state(browser && matchMedia('(pointer: coarse)').matches);
</script>

<!-- One pin wherever there is one; its tip is what is on the spot. -->
{#snippet pinPicture()}
	<svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true">
		<path
			d="M18.5 14.2L13.6 21.8C12.89 22.9 11.11 22.9 10.4 21.8L5.5 14.2C5.42 14.08 5.37 13.95 5.3 13.82C5.12 13.47 4.95 13.11 4.8 12.74C4.38 11.75 4.06 10.7 4.01 9.62C3.96 8.65 4.11 7.67 4.42 6.75C5.55 3.51 8.63 1.6 12 1.6C15.37 1.6 18.45 3.51 19.58 6.75C19.89 7.67 20.04 8.65 19.99 9.62C19.94 10.7 19.62 11.75 19.2 12.74C19.05 13.11 18.88 13.47 18.7 13.82C18.63 13.95 18.58 14.08 18.5 14.2Z"
		/>
		<circle cx="12" cy="9.5" r="2.9" />
	</svg>
{/snippet}

<div class={['board', { hug }]} bind:this={board}>
	{#if info}
		{const { src, alt } = $derived(info)}
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<div
			bind:this={frame}
			class={['frame', { interactive: placeable, drawing, touched, measured: fitted !== undefined }]}
			data-keep="picture"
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
			style:cursor={drawing ? cursor : undefined}
			style:width={fitted ? `${fitted.width}px` : undefined}
			style:height={fitted ? `${fitted.height}px` : undefined}
		>
			<img
				bind:this={imageEl}
				class={{ broken }}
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

			{#if outline && !broken}
				<!-- The viewBox is the normalised space itself, so no conversion is
				     needed and the outline never distorts with the image. -->
				<div class="overlay" aria-hidden="true">
					<svg data-appear="1" viewBox="0 0 1 1" preserveAspectRatio="none">
						<!-- Past the edges, as it comes in from a little lower. -->
						<path class="around" d="M-1-1H2V2H-1Z{outline}" />
						<path class="edge" d={outline} vector-effect="non-scaling-stroke" />
						<path class="line" d={outline} vector-effect="non-scaling-stroke" />
					</svg>
				</div>
			{/if}

			{#each broken ? [] : corners as { right, bottom, x, y } (`${right} ${bottom}`)}
				<span class="corner" aria-hidden="true" style:--x="{x * 100}%" style:--y="{y * 100}%"></span>
			{/each}

			{#each broken ? [] : standing as pin, i (i)}
				<span
					class={['dot', { 'on-target': scored?.(pin) === true, missed: scored?.(pin) === false }]}
					data-drop={i}
					style:--x="{pin.x * 100}%"
					style:--y="{pin.y * 100}%"
				>
					{@render pinPicture()}
				</span>
			{/each}

			{#if myPin && !broken}
				<span
					bind:this={mine}
					class={['mine', { placing: interactive, 'on-target': mineScored === true, wrong: mineScored === false }]}
					title={m.your_pin()}
					style:--x="{myPin.x * 100}%"
					style:--y="{myPin.y * 100}%"
				>
					{@render pinPicture()}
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
		border-radius: 0.8em;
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

	.frame.interactive:focus {
		outline: none;
	}

	.frame.interactive:focus-visible:not(.touched) {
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
		box-shadow: var(--raised-shadow);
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
		overflow: hidden;
		border-radius: inherit;
	}

	.overlay svg {
		display: block;
		width: 100%;
		height: 100%;
		overflow: visible;
	}

	.around {
		fill: rgb(20 16 30 / var(--around, 52%));
		fill-rule: evenodd;
	}

	/* White on a dark edge can be seen on any picture. */
	.edge,
	.line {
		fill: none;
		stroke: rgb(20 16 30 / 55%);
		stroke-width: 6px;
		stroke-linejoin: round;
	}

	.line {
		stroke: #fff;
		stroke-width: 3px;
	}

	/* While it is drawn, the rest has to be seen as well. */
	.drawing .overlay {
		--around: 42%;
	}

	/* What the target is pulled by. Its place is the picture's, also where that is mirrored */
	.corner {
		position: absolute;
		left: var(--x);
		top: var(--y);
		translate: -50% -50%;
		width: 0.7em;
		height: 0.7em;
		border-radius: 50%;
		box-sizing: border-box;
		background: #fff;
		border: 1.5px solid rgb(20 16 30 / 55%);
		pointer-events: none;
	}

	/* A marker, not a dot: a spot on a picture is something you point at, and the
	   tip says which exact pixel was meant. `translate` rather than `transform`, so
	   that it survives anything animating `transform`. */
	.dot,
	.mine {
		position: absolute;
		left: var(--x);
		top: var(--y);
		/* The tip is a little above the foot of its picture. */
		translate: -50% -94.5%;
		line-height: 0;
		color: var(--primary);
		filter: drop-shadow(0 0.04em 0.05em rgb(0 0 0 / 45%));
		pointer-events: none;
	}

	.dot svg,
	.mine svg {
		overflow: visible;
	}

	.dot path,
	.mine path {
		fill: currentColor;
		stroke: #fff;
		stroke-width: 2.4px;
		paint-order: stroke;
	}

	.dot circle,
	.mine circle {
		fill: #fff;
	}

	.dot {
		font-size: 1.7em;
	}

	/* One that scored takes the answer's colour and stands before the rest; one that missed is
	   smaller and has none. */
	.on-target {
		z-index: 1;
		color: var(--correct);
	}

	.dot.missed {
		font-size: 1.3em;
		color: #6f6b7a;
	}

	.mine {
		font-size: 2.7em;
	}

	.mine.wrong {
		color: var(--incorrect);
	}

	@media (prefers-reduced-motion: no-preference) {
		.mine.placing {
			animation: land var(--appear) var(--ease-out);
		}
	}

	@keyframes land {
		from {
			transform: translateY(-0.5em);
			opacity: 0;
		}
	}

	@media (forced-colors: active) {
		.overlay,
		.dot,
		.mine {
			forced-color-adjust: none;
		}
	}
</style>
