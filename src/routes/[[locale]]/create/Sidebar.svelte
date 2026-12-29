<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import { prefersReducedMotion } from 'svelte/motion';
	import { type DndEvent, dndzone, TRIGGERS } from 'svelte-dnd-action';
	import { limits } from '$lib/limits';
	import * as m from '$lib/paraglide/messages.js';
	import { appear, comeOut, glide, isStill } from '$lib/question-types/editor/motion';
	import { trueFalsePairs } from '$lib/question-types/trueFalse';
	import type { Slide } from '$lib/types';
	import { newId } from '$lib/typing';
	import IconButton from '$lib/ui/IconButton.svelte';
	import QuietButton from '$lib/ui/QuietButton.svelte';
	import { plainCopy } from '$lib/util';
	import Add from '~icons/ui/add';
	import ChevronLeft from '~icons/ui/chevron-left';
	import ChevronRight from '~icons/ui/chevron-right';
	import FirstPage from '~icons/ui/first';
	import LastPage from '~icons/ui/last';
	import { changeSlide, type Forms, isDragged, slideKind } from './convert';
	import type { SlideTemplate } from './slideTemplates';
	import Thumbnail from './Thumbnail.svelte';
	import TypePicker from './TypePicker.svelte';

	let {
		slides = $bindable(),
		selectedSlideIndex = $bindable(),
		deleted,
		ondeleted,
		onundo
	}: {
		slides: Slide[];
		selectedSlideIndex: number;
		/** Whether a question was just deleted, and can still be brought back */
		deleted: boolean;
		onundo: () => void;
		/** Called once a question is gone, to offer it back */
		ondeleted: () => Promise<void>;
	} = $props();

	/**
	 * After a tap the drag library makes a click of its own, which is a plain event, besides the
	 * one of the browser. Two questions would be deleted, or copied, at once.
	 */
	function onclickcapture(event: Event) {
		if (!(event instanceof MouseEvent)) event.stopPropagation();
	}

	/** The drag library waits this long for the others to have made room */
	const DRAG_MS = 200;
	let dragging = $state(false);

	/** The copy just made of a question */
	let copy: Slide['id'] | undefined;

	/** How a question comes into the list */
	function arrive(node: Element, slide: Slide) {
		// A dragged one was there all along
		if (dragging || isDragged(slide)) return { duration: 0 };
		return slide.id === copy ? comeOut(node) : appear(node);
	}

	/**
	 * The drag library puts back the questions as they were when the drag began, so undoing or
	 * deleting one meanwhile would leave some of them twice.
	 */
	function onkeydowncapture(event: KeyboardEvent) {
		if (!dragging) return;
		event.preventDefault();
		event.stopPropagation();
	}

	async function handleConsider(e: CustomEvent<DndEvent<Slide>>) {
		const { trigger, id: draggedId } = e.detail.info;
		if (trigger === TRIGGERS.DRAG_STARTED) {
			const at = slides.findIndex(({ id }) => String(id) === String(draggedId));
			const original = document.getElementById(`slide_${at}`);
			// The library puts it at the end of the page, where for a moment it would take up room
			// and scroll the page to its top
			tick().then(() => original?.style.setProperty('position', 'fixed'));
		}
		dragging = true;
		const id = slides.at(selectedSlideIndex)?.id ?? 0;
		slides = e.detail.items;
		const newIndex = e.detail.items.findIndex((s) => s.id === id);
		selectedSlideIndex =
			newIndex === -1
				? e.detail.items.findIndex((s) => s.id.toString().startsWith('id'))
				: newIndex;
	}

	async function handleFinalize(e: CustomEvent<DndEvent<Slide>>) {
		const id = slides.at(selectedSlideIndex)?.id ?? 0;

		slides = e.detail.items;

		if (id.toString().startsWith('id')) {
			selectedSlideIndex = e.detail.items.findIndex(
				(s) => s.id.toString() === e.detail.info.id.toString()
			);
		}
		await tick();
		dragging = false;
		// The list may have scrolled on under it, at its edge
		const dropped = String(e.detail.info.id);
		scrollTo(
			slides.findIndex((slide) => String(slide.id) === dropped),
			true
		);
	}

	let section = $state<HTMLElement>();
	let stripHeight = $state(0);

	let nav = $state<HTMLElement>();
	let navHeight = $state(0);
	let scrollY = $state(0);
	/** How much of the bar above is in view, which the list leaves room for */
	let barInView = $state(0);
	$effect(() => {
		// The bar can wrap to another line, which leaves the list less height
		void [scrollY, navHeight];
		barInView = Math.max(0, nav?.getBoundingClientRect().top ?? 0);
	});

	function clamp(min: number, value: number, max: number): number {
		return Math.min(max, Math.max(value, min));
	}

	/** Goes to a question, and to the top of it. */
	export async function show(index: number) {
		await changeSelected(index);
		window.scrollTo({ top: 0 });
	}

	/** Whether the list is a strip below the question, as on a phone */
	const isStrip = () => matchMedia('(max-width: 900px)').matches;

	function focusSelected() {
		document
			.querySelector<HTMLElement>(`#slide_${selectedSlideIndex} .thumb, .empty button`)
			?.focus({ preventScroll: true });
	}

	/** Brings the open question into view in the list, and with `focus` the keyboard to it. */
	export async function reveal(focus = false) {
		await changeSelected(selectedSlideIndex);
		if (focus) focusSelected();
	}

	/**
	 * Selects a question and scrolls the list to it: at once, or with `along` together with the
	 * questions that move, which would jump first otherwise.
	 */
	async function changeSelected(newValue: number, along = false) {
		const clamped = Math.min(Math.max(0, newValue), slides.length - 1);
		selectedSlideIndex = clamped;
		await tick();
		scrollTo(clamped, along);
	}

	function scrollTo(index: number, along: boolean) {
		const slide = document.querySelector<HTMLElement>(`#slide_${index}`);
		if (!section || !slide) return;

		// By its place in the list, which it may still be on its way to
		const { offsetTop, offsetLeft, offsetWidth, offsetHeight } = slide;
		const top = offsetTop - section.scrollTop;
		const left = offsetLeft - section.scrollLeft;
		section.scrollBy({
			top: clamp(top + offsetHeight - section.clientHeight, 0, top),
			left: clamp(left + offsetWidth - section.clientWidth, 0, left),
			behavior: along && !isStill() ? 'smooth' : 'instant'
		});
	}

	let strip = $state<HTMLElement>();

	/**
	 * On a phone the strip stays under the finger, however long what is above it becomes. It is
	 * at the end of the page, so that is measured from there; out of view it isn't what counts.
	 */
	async function keepStrip(change: () => Promise<void>) {
		const { documentElement: page } = document;
		const isInView = isStrip() && strip && strip.getBoundingClientRect().top < innerHeight - 1;
		const toEnd = page.scrollHeight - window.scrollY;
		await change();
		if (isInView) window.scrollTo({ top: page.scrollHeight - toEnd, behavior: 'instant' });
	}

	// The notice about a deleted question comes and goes above it.
	$effect.pre(() => {
		void deleted;
		untrack(() => keepStrip(tick));
	});

	// A slide opened by its number may be far down the list.
	onMount(() => changeSelected(selectedSlideIndex));

	let picker = $state<TypePicker>();
	async function remove(index: number) {
		await keepStrip(async () => {
			slides.splice(index, 1);
			if (index <= selectedSlideIndex) selectedSlideIndex = Math.max(0, selectedSlideIndex - 1);
			await ondeleted();
			// The notice takes some of the list's room, and so has to be there by now
			await tick();
			await changeSelected(selectedSlideIndex, true);
		});
		// The button pressed is gone, and with it the place the keyboard was at
		focusSelected();
	}

	/** Said to those who can't see where a question went */
	let moved = $state('');

	async function move(from: number, to: number) {
		if (to < 0 || to >= slides.length) return;
		slides.splice(to, 0, ...slides.splice(from, 1));
		await changeSelected(to, true);
		moved = m.slide_index({ index: to + 1, total: slides.length });
	}

	/** Brings back the question just deleted. */
	export async function undoDelete() {
		await keepStrip(async () => {
			onundo();
			await tick();
			await changeSelected(selectedSlideIndex);
		});
		focusSelected();
	}

	/** Offers the kinds of question to add. */
	export function add() {
		if (slides.length >= limits.fuiz.maxSlidesCount) return;
		const open = slides.at(selectedSlideIndex);
		// Often the next question is of the same type
		const start = open && slideKind(open, trueFalsePairs());
		picker?.open(m.add_slide(), addSlide, { start });
	}

	/** What each question was before its type was changed, for as long as the quiz is open */
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- nothing on the page shows it
	const forms = new Map<Slide['id'], Forms>();

	/** Offers the types the open question could be instead. */
	export function changeType() {
		const slide = slides.at(selectedSlideIndex);
		if (!slide) return;
		const kind = slideKind(slide, trueFalsePairs());
		const change = ({ key, create }: SlideTemplate) => {
			const fresh = create(slide.id);
			const index = slides.findIndex(({ id }) => id === slide.id);
			if (index === -1) return;
			const known = forms.get(slide.id) ?? { byKind: new Map(), given: [] };
			forms.set(slide.id, known);
			slides[index] = plainCopy(
				changeSlide(plainCopy(slide), kind, key, fresh, maxAnswers(fresh), known)
			);
		};
		picker?.open(m.question_type(), change, { now: kind, start: kind });
	}

	function maxAnswers(slide: Slide): number {
		return 'TypeAnswer' in slide
			? limits.fuiz.typeAnswer.maxAnswerCount
			: limits.fuiz.multipleChoice.maxAnswerCount;
	}

	/**
	 * Arrow keys go through the questions, or move the one they are on with Alt. Delete
	 * removes it.
	 */
	async function onkeydown(event: KeyboardEvent) {
		const thumb = event.target instanceof Element && event.target.closest('.thumb');
		if (!thumb || event.ctrlKey || event.metaKey || event.shiftKey) return;
		const from = slides.findIndex((_, i) => thumb.closest(`#slide_${i}`));
		if (from === -1) return;
		const rtl = getComputedStyle(thumb).direction === 'rtl';
		const steps: Record<string, number> = {
			ArrowDown: from + 1,
			ArrowUp: from - 1,
			ArrowRight: rtl ? from - 1 : from + 1,
			ArrowLeft: rtl ? from + 1 : from - 1,
			Home: 0,
			End: slides.length - 1
		};
		if (event.altKey) {
			const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
			if (!step) return;
			event.preventDefault();
			await move(from, from + step);
		} else if (event.key === 'Delete') {
			event.preventDefault();
			// Held down, it would go through the whole quiz
			if (!event.repeat) await remove(from);
		} else if (event.key in steps) {
			event.preventDefault();
			await changeSelected(steps[event.key]);
		} else return;
		await tick();
		focusSelected();
	}

	async function addSlide({ create }: SlideTemplate) {
		// `slides` is a deeply reactive prop, so pushing is enough; no
		// `slides = slides` reassignment is needed to trigger an update.
		slides.push(create(newId()));
		await show(slides.length - 1);
		// Ready to type the question. On a phone that would bring the keyboard up over it.
		if (!matchMedia('(pointer: coarse)').matches) {
			document.querySelector<HTMLElement>('#question_title')?.focus();
		}
	}
</script>

<svelte:window bind:scrollY {onkeydowncapture} />

<nav
	bind:this={nav}
	bind:clientHeight={navHeight}
	id="sidebar"
	class:bare={slides.length === 0}
	aria-label={m.questions_title()}
	style:--strip="{stripHeight}px"
	style:--bar="{barInView}px"
>
	<div class="sidebar-body">
		<!-- Only listens to the questions inside -->
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div class="slides-wrap" bind:this={strip} bind:clientHeight={stripHeight} {onkeydown} {onclickcapture}>
			<div
				bind:this={section}
				use:dndzone={{
					items: slides,
					flipDurationMs: prefersReducedMotion.current ? 0 : DRAG_MS,
					dropTargetStyle: {},
					delayTouchStart: true,
					// Held at the edge of the strip, half of the question is outside of it, but not
					// the finger
					useCursorForDetection: true,
					// Its keys take two more stops for every question, and it speaks only English
					autoAriaDisabled: true,
					zoneTabIndex: -1,
					zoneItemTabIndex: -1
				}}
				role="list"
				class="slides"
				onconsider={handleConsider}
				onfinalize={handleFinalize}
			>
				{#each slides as slide, index (slide.id)}
					<div
						id="slide_{index}"
						class="slide-wrap"
						class:open={index === selectedSlideIndex}
						role="listitem"
						in:arrive={slide}
						animate:glide={dragging ? { duration: DRAG_MS } : {}}
					>
						<Thumbnail
							{slide}
							{index}
							selected={index === selectedSlideIndex}
							onselect={() => {
								// The strip stays under the finger; beside the question it is always in view
								if (isStrip()) keepStrip(() => changeSelected(index));
								else show(index);
								// The list keeps a press from doing so, which starts a drag there
								document
									.querySelector<HTMLElement>(`#slide_${index} .thumb`)
									?.focus({ preventScroll: true });
							}}
							ondelete={() => remove(index)}
							full={slides.length >= limits.fuiz.maxSlidesCount}
							onduplicate={async () => {
								const sameSlide = plainCopy(slide);
								sameSlide.id = newId();
								copy = sameSlide.id;
								slides.splice(index + 1, 0, sameSlide);
								await changeSelected(index + 1, true);
								focusSelected();
							}}
						/>
					</div>
				{/each}
			</div>
		</div>
		<div class="notice" role="status">
			{#if deleted}
				<span>{m.question_deleted()}</span>
				<button type="button" onclick={undoDelete}>{m.undo()}</button>
			{/if}
		</div>
		<span class="sr-only" role="status">{moved}</span>
		<div id="add-button" title="{m.add_slide()} (Ctrl+Enter)">
			<QuietButton
				disabled={slides.length >= limits.fuiz.maxSlidesCount}
				onclick={add}
			>
				<div class="add-label">
					<span>
						<Add height="1.2em" />
						<span class="words">{m.add_slide()}</span>
					</span>
				</div>
			</QuietButton>
		</div>
	</div>
	<div id="controls">
		<div>
			<IconButton alt={m.first_slide()} padding="0.2em" disabled={selectedSlideIndex <= 0} onclick={() => show(0)}
				><FirstPage height="1.2em" /></IconButton
			>
		</div>
		<div>
			<IconButton
				alt={m.prev_slide()}
				padding="0.2em"
				disabled={selectedSlideIndex <= 0}
				onclick={() => show(selectedSlideIndex - 1)}
				><ChevronLeft height="1.2em" /></IconButton
			>
		</div>
		<div>
			<div class="counter">
				{selectedSlideIndex + 1} / {slides.length}
			</div>
		</div>
		<div>
			<IconButton
				alt={m.next_slide()}
				padding="0.2em"
				disabled={selectedSlideIndex >= slides.length - 1}
				onclick={() => show(selectedSlideIndex + 1)}
				><ChevronRight height="1.2em" /></IconButton
			>
		</div>
		<div>
			<IconButton
				alt={m.last_slide()}
				padding="0.2em"
				disabled={selectedSlideIndex >= slides.length - 1}
				onclick={() => show(slides.length - 1)}><LastPage height="1.2em" /></IconButton
			>
		</div>
	</div>
</nav>

<TypePicker bind:this={picker} />

<style>
	#sidebar {
		width: 12em;
		background: var(--surface-container-low);
		display: flex;
		flex-direction: column;
	}

	/* Nothing to list or go through yet: the button in the middle does it all */
	#sidebar.bare {
		display: none;
	}

	.sidebar-body {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: stretch;
		justify-content: space-between;
		box-sizing: border-box;
		/* Stays beside a slide longer than the window */
		position: sticky;
		top: 0;
		max-height: calc(100dvh - var(--bar));
	}

	.slides-wrap {
		flex: 1;
		box-sizing: border-box;
	}

	.slides {
		display: flex;
		position: relative;
		isolation: isolate;
		width: 0;
		/* While dragging, the library sets one without room for the scroll bar */
		min-width: 100% !important;
		min-height: 100%;
		flex-direction: column;
		gap: 0.2em;
		overflow: auto;
	}

	.slide-wrap {
		position: relative;
		padding: 0.4em;
		box-sizing: border-box;
		height: fit-content;
	}

	/* Moving past another, it is the one in front */
	.slide-wrap.open {
		z-index: 1;
	}

	/* The one being dragged has the focus, and its ring is on what is in it */
	:global(#dnd-action-dragged-el) {
		outline: none;
	}

	.counter {
		height: 1.2em;
		min-width: 3em;
		padding: 0.2em 0.4em;
		white-space: nowrap;
		text-align: center;
		font-weight: bold;
		line-height: 1.2;
	}

	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

	.notice:not(:empty) {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.3em;
		margin: 0.4em 0.4em 0;
		padding: 0.3em 0.3em 0.3em 0.6em;
		border-radius: 0.5em;
		background: var(--surface-container-high);
		font-size: 0.9em;
	}

	.notice button {
		appearance: none;
		font: inherit;
		font-weight: bold;
		color: var(--primary-ink);
		background: none;
		border: 1px solid transparent;
		border-radius: 0.35em;
		padding: 0.3em 0.5em;
		cursor: pointer;
	}

	.notice button:hover {
		background: var(--hover);
	}

	#add-button {
		padding: 0.4em;
	}

	#controls {
		display: none;
		padding: 0.4em;

		& > div {
			background: color-mix(in srgb, currentColor 20%, transparent);
			border-radius: 0.2em;
		}
	}

	/* Back points the way the page reads from. */
	#controls:dir(rtl) :global(svg) {
		transform: scaleX(-1);
	}

	/* The slides list is a flex child that must not grow past its parent, so it
	   takes its height from the flex box rather than its content. Scoped to
	   `.slides`, since the add-slide dialog has sections of its own. */
	.slides {
		height: 0;
	}

	.add-label {
		padding: 0.2em 0.4em;
		height: 100%;
		box-sizing: border-box;
		display: grid;
		place-items: center;
		text-align: center;
		text-wrap: balance;
		line-height: 1.25;
	}

	/* In the line of the words, so when they wrap it stays beside the first. */
	.add-label > span > :global(svg) {
		vertical-align: -0.25em;
	}

	@media only screen and (max-width: 900px) {
		/* The buttons to go through the questions stay at the bottom of the screen, and
		   the questions themselves wait right below them, at the end of the page. */
		#sidebar {
			position: sticky;
			bottom: calc(-1 * var(--strip));
			z-index: 1;
			width: unset;
			display: grid;
			grid-template-columns: minmax(0, 1fr) auto;
			align-items: center;
		}

		.sidebar-body {
			display: contents;
		}

		#controls {
			display: flex;
			align-items: center;
			gap: 0.2em;
			grid-row: 2;
		}

		/* Above the buttons, so that neither they nor the questions move */
		.notice {
			grid-row: 1;
			grid-column: 1 / -1;
		}

		.notice:not(:empty) {
			justify-content: center;
		}

		.slides-wrap {
			grid-row: 3;
			grid-column: 1 / -1;
			/* A grid item is as wide as its content unless told otherwise */
			min-width: 0;
		}

		.slides {
			height: unset;
			min-height: 0;
			flex-direction: row;
		}
	}

	/* Easier to hit with a finger, and to tell apart */
	@media (pointer: coarse) {
		.slide-wrap :global(.actions) {
			--icon-pad: 0.3em;
		}
	}

	/* The words leave their place to the buttons, and are still read out. */
	@media only screen and (max-width: 36em) {
		.words {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}

		#controls,
		#add-button {
			font-size: 1.1em;
		}
	}

	/* 320px: room for the way back and on, the ends are a few steps away */
	@media only screen and (max-width: 22em) {
		#controls > div:is(:first-child, :last-child) {
			display: none;
		}
	}

	/* A field gone to by the keyboard stops above the buttons, not behind them. */
	@media only screen and (max-width: 900px) {
		:global(html:has(#sidebar)) {
			scroll-padding-bottom: 5em;
		}
	}
</style>
