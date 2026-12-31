<script lang="ts">
	import { tick } from 'svelte';
	import { flip } from 'svelte/animate';
	import { prefersReducedMotion } from 'svelte/motion';
	import * as m from '$lib/paraglide/messages.js';
	import { getLook } from '$lib/presentation.svelte';
	import AnswerStage from '$lib/question-types/player/AnswerStage.svelte';
	import { draftOrder, keepDraft } from '$lib/question-types/player/draft';
	import { symbolFor } from '$lib/symbols';
	import Formatted from '$lib/text/Formatted.svelte';
	import { plainText } from '$lib/text/markup';
	import type { Media } from '$lib/types';
	import FancyButton from '$lib/ui/FancyButton.svelte';
	import { longestWord } from '$lib/ui/FitText.svelte';
	import IconButton from '$lib/ui/IconButton.svelte';
	import ArrowDownward from '~icons/ui/arrow-down';
	import ArrowUpward from '~icons/ui/arrow-up';
	import { moved, placeOf, type Slot, stepsAside } from './reorder';

	type Item = { answer: string; id: number };

	let {
		questionText,
		name,
		score,
		media,
		axisLabels,
		showAnswers,
		answers,
		onanswer
	}: {
		questionText: string;
		name: string;
		score: number;
		media: Media | null | undefined;
		axisLabels: { from?: string | null; to?: string | null };
		showAnswers: boolean;
		answers: string[];
		onanswer: (answer: string[]) => void;
	} = $props();

	const look = getLook();

	// svelte-ignore state_referenced_locally
	const draft = keepDraft('Order', questionText + answers.join('\n'));
	// svelte-ignore state_referenced_locally
	const order = draftOrder(draft.read(), answers.length) ?? answers.map((_, i) => i);
	let items = $state<Item[]>(order.map((id) => ({ answer: answers[id], id })));
	$effect(() => draft.write(items.map(({ id }) => id)));

	// Long answers are set smaller, so that more of the list is on the screen at once.
	let long = $derived(Math.max(...answers.map((answer) => answer.length)) > 30);

	let list = $state<HTMLElement>();
	/** Says where an item has come to, for whoever can't see it move. */
	let said = $state('');

	function say(index: number) {
		said = `${items[index].answer}: ${index + 1}/${items.length}`;
	}

	/** How soon after one tap on an arrow another there is still about the same item. */
	const AGAIN_MS = 500;
	let taps: { item: number; row: number; by: 1 | -1; at: number } | undefined;

	/**
	 * Quick taps on one arrow move one item on and on. It goes out from under the finger, and the
	 * second tap would hit the item that has come in its place and swap the two back.
	 */
	function press(row: number, by: 1 | -1) {
		const at = performance.now();
		const again = taps?.by === by && taps.row === row && at - taps.at < AGAIN_MS;
		const item = again && taps ? taps.item : items[row].id;
		taps = { item, row, by, at };
		step(
			items.findIndex(({ id }) => id === item),
			by
		);
	}

	/** Moves an item by its arrows, which stay under the focus wherever the item goes. */
	async function step(from: number, by: 1 | -1) {
		const to = from + by;
		if (to < 0 || to >= items.length) return;
		items = moved(items, from, to);
		say(to);
		await tick();
		const [up, down] = list?.children[to]?.querySelectorAll<HTMLElement>('.moves button') ?? [];
		// At either end of the list only the other arrow can still be pressed.
		const same = by === -1 ? up : down;
		(same?.matches(':disabled') ? (by === -1 ? down : up) : same)?.focus();
	}

	/**
	 * The item being dragged. It follows the pointer and the others make room, but the list
	 * itself only changes when it is let go: moving an element in the page while a finger is
	 * on it can end the touch.
	 */
	let drag = $state<{
		pointer: number;
		from: number;
		startY: number;
		y: number;
		startScroll: number;
		scroll: number;
		slots: Slot[];
	}>();
	let by = $derived.by(() => {
		if (!drag) return 0;
		// It stays within the list, however far the finger goes.
		const { slots, from } = drag;
		const { top, height } = slots[from];
		const last = slots[slots.length - 1];
		const far = drag.y - drag.startY + drag.scroll - drag.startScroll;
		const end = last.top + last.height - top - height;
		return Math.max(slots[0].top - top, Math.min(end, far));
	});
	let to = $derived(drag ? placeOf(drag.slots, drag.from, by) : 0);
	let shifts = $derived(
		drag
			? stepsAside(drag.slots, drag.from, to).map((shift, i) => (i === drag?.from ? by : shift))
			: undefined
	);

	function scroller() {
		return list?.closest('.stage') ?? undefined;
	}

	function grab(event: PointerEvent, from: number) {
		if (!list || drag || event.button !== 0 || !event.isPrimary) return;
		// Keeps the drag from selecting text.
		event.preventDefault();
		const scroll = scroller()?.scrollTop ?? 0;
		drag = {
			pointer: event.pointerId,
			from,
			startY: event.clientY,
			y: event.clientY,
			startScroll: scroll,
			scroll,
			slots: Array.from(list.children, (child) => {
				const { offsetTop, offsetHeight } = child as HTMLElement;
				return { top: offsetTop, height: offsetHeight };
			})
		};
	}

	function drop() {
		if (!drag) return;
		const { from } = drag;
		const place = to;
		drag = undefined;
		if (place === from) return;
		items = moved(items, from, place);
		say(place);
	}

	/** How near the top or bottom of the screen a dragged item scrolls the list, and how fast. */
	const EDGE = 48;
	const SPEED = 10;

	$effect(() => {
		if (drag === undefined) return;
		const box = scroller();
		if (!box) return;
		let frame = requestAnimationFrame(function scroll() {
			frame = requestAnimationFrame(scroll);
			if (!drag || drag.y === drag.startY) return;
			const { top } = box.getBoundingClientRect();
			// The bottom of what can be seen of the list, above the button to send it.
			const bottom =
				box.querySelector('.footer')?.getBoundingClientRect().top ??
				box.getBoundingClientRect().bottom;
			const over = Math.max(0, drag.y - bottom + EDGE) - Math.max(0, top + EDGE - drag.y);
			if (over === 0) return;
			box.scrollTop += Math.max(-1, Math.min(1, over / EDGE)) * SPEED;
			drag.scroll = box.scrollTop;
		});
		return () => cancelAnimationFrame(frame);
	});
</script>

<svelte:window
	onpointermove={(event) => {
		if (drag?.pointer === event.pointerId) drag.y = event.clientY;
	}}
	onpointerup={(event) => {
		if (drag?.pointer === event.pointerId) drop();
	}}
	onpointercancel={(event) => {
		if (drag?.pointer === event.pointerId) drag = undefined;
	}}
	onkeydown={(event) => {
		if (event.key === 'Escape') drag = undefined;
	}}
/>

<AnswerStage
	{name}
	{score}
	{questionText}
	media={showAnswers ? media : undefined}
	onsubmit={() => onanswer(items.map(({ answer }) => answer))}
>
	<div class="content">
		{#if axisLabels.from?.length}
			<div class="axis-label" dir="auto" data-spoken>{axisLabels.from}</div>
		{/if}
		<div class="row">
			<div class="arrow">
				<div class="arrow-body"></div>
				<div class="arrow-head"></div>
			</div>
			<ol role="list" class={['list', { long, dragging: drag !== undefined }]} bind:this={list}>
				{#each items as item, index (item.id)}
					{const symbol = $derived(symbolFor(look.symbols, item.id))}
					<li
						class={['item', { held: drag?.from === index }]}
						style:translate={shifts ? `0 ${shifts[index]}px` : undefined}
						animate:flip={{ duration: prefersReducedMotion.current ? 0 : 200 }}
					>
						<!-- svelte-ignore a11y_no_static_element_interactions -->
						<!-- The arrows beside it do the same from the keyboard. -->
						<div class="tile" data-keep="answer-{item.id}" onpointerdown={(event) => grab(event, index)}>
							<FancyButton active={false} palette={item.id} height="100%">
								<span class="tile-content" data-spoken>
									<span class="icon">
										<symbol.icon title={symbol.label()} height="1em" width="1em" />
									</span>
									<span class="text" dir="auto">
										<span style:--longest={longestWord(plainText(item.answer))}><Formatted text={item.answer} /></span>
									</span>
								</span>
							</FancyButton>
						</div>
						<div class="moves">
							<IconButton
								alt="{m.move_up()}: {item.answer}"
								disabled={index === 0}
								onclick={() => press(index, -1)}
							>
								<ArrowUpward height="1.4em" />
							</IconButton>
							<IconButton
								alt="{m.move_down()}: {item.answer}"
								disabled={index === items.length - 1}
								onclick={() => press(index, 1)}
							>
								<ArrowDownward height="1.4em" />
							</IconButton>
						</div>
					</li>
				{/each}
			</ol>
		</div>
		{#if axisLabels.to?.length}
			<div class="axis-label" dir="auto" data-spoken>{axisLabels.to}</div>
		{/if}
		<div class="sr-only" role="status">{said}</div>
	</div>
	{#snippet footer()}
		<FancyButton type="submit">
			<span class="submit">{m.submit()}</span>
		</FancyButton>
	{/snippet}
</AnswerStage>

<style>
	.content {
		container-type: inline-size;
		position: relative;
		display: flex;
		flex-direction: column;
		gap: 0.4em;
	}

	.axis-label {
		overflow-wrap: anywhere;
	}

	.submit {
		display: block;
		padding: 0.2em 0.6em;
	}

	.row {
		display: flex;
		justify-content: space-between;
		gap: 0.5em;
	}

	.arrow {
		display: flex;
		align-items: center;
		flex-direction: column;
		/* Its shape is only colours, which forced colors would drop. */
		forced-color-adjust: none;
	}

	.arrow-body {
		width: 0.2em;
		flex: 1;
		background-color: currentColor;
	}

	.arrow-head {
		width: 0;
		height: 0;
		border-left: 0.6em solid transparent;
		border-right: 0.6em solid transparent;
		border-top: 0.6em solid currentColor;
	}

	.list {
		position: relative;
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 0.4em;
		list-style: none;
		padding: 0;
		margin: 0;
	}

	.item {
		display: flex;
		align-items: center;
		gap: 0.4em;
	}

	.dragging .item:not(.held) {
		transition: translate var(--quick) var(--ease-out);
	}

	.held {
		position: relative;
		z-index: 1;
		filter: drop-shadow(0 0.2em 0.3em rgba(0, 0, 0, 0.35));
	}

	.tile {
		flex: 1;
		min-width: 0;
		cursor: grab;
		user-select: none;
		-webkit-user-select: none;
		-webkit-touch-callout: none;
		/* Dragging starts here; a swipe over the arrows still scrolls a long list. */
		touch-action: none;
	}

	.dragging .tile {
		cursor: grabbing;
	}

	.tile-content {
		height: 100%;
		display: flex;
		align-items: center;
	}

	.icon {
		display: flex;
		padding: 0.2em;
	}

	.text {
		display: block;
		flex: 1;
		min-width: 0;
		text-align: center;
		overflow-wrap: anywhere;
		container-type: inline-size;
	}

	/* Small enough for the longest word to stay whole, down to about half. */
	.text span {
		font-size: clamp(0.55em, 160cqw / var(--longest), var(--answer-size, 1em));
	}

	.long {
		--answer-size: 0.85em;
	}

	.long .text {
		line-height: 1.2;
	}

	/* Big enough to hit in a hurry. */
	.moves {
		display: flex;
		--icon-pad: 0.3em;
	}

	/* With the text set very large, the arrows leave the words no room beside them. */
	@container (max-width: 12em) {
		.moves {
			flex-direction: column;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.dragging .item:not(.held) {
			transition: none;
		}
	}
</style>
