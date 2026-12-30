<script lang="ts">
	import { onDestroy, tick } from 'svelte';
	import * as m from '$lib/paraglide/messages.js';
	import ArrowDownward from '~icons/ui/arrow-down';
	import ArrowUpward from '~icons/ui/arrow-up';
	import Grip from '~icons/ui/grip';
	import { isStill } from './motion';

	/**
	 * What an answer is dragged by to another place among the others. Where dragging isn't
	 * possible, the arrow keys move it, and a tap offers the same.
	 *
	 * It has to be somewhere in an element with `data-movable`, next to the others of the list.
	 */
	let {
		index,
		count,
		text,
		onmove
	}: {
		index: number;
		count: number;
		/** The answer itself, to say where it went */
		text: string;
		onmove: (to: number) => void;
	} = $props();

	const id = $props.id();

	let grip = $state<HTMLElement>();
	let menu = $state<HTMLElement>();
	let moved = $state('');

	/** How far the pointer strays, in pixels, without dragging anything */
	const STRAY = 5;

	/** Moves the answer, and stays on it. */
	async function move(to: number) {
		if (to < 0 || to >= count) return;
		onmove(to);
		await tick();
		// Taken to another place in the page, it loses the focus
		grip?.focus({ preventScroll: true });
		moved = `${text || m.answer_text()}, ${to + 1} / ${count}`;
	}

	function onkeydown(event: KeyboardEvent) {
		const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
		if (!step || event.ctrlKey || event.metaKey) return;
		event.preventDefault();
		event.stopPropagation();
		move(index + step);
	}

	let drag: AbortController | undefined;
	onDestroy(() => drag?.abort());

	/** Whether the last press dragged, and so was no tap */
	let dragged = false;

	function onpointerdown(event: PointerEvent) {
		dragged = false;
		if (event.button !== 0 || !event.isPrimary) return;
		const row = grip?.closest<HTMLElement>('[data-movable]');
		const list = row?.parentElement;
		if (!row || !list) return;
		const box = row.getBoundingClientRect();
		const held = { x: event.clientX - box.left, y: event.clientY - box.top };
		const start = { x: event.clientX, y: event.clientY };

		/** Keeps the answer under the pointer, wherever its place in the list is by now. */
		const follow = ({ clientX, clientY }: PointerEvent) => {
			const area = list.getBoundingClientRect();
			const x = clientX - held.x - area.left - row.offsetLeft;
			const y = clientY - held.y - area.top - row.offsetTop;
			row.style.translate = `${x}px ${y}px`;
		};

		/** The place in the list the pointer is over */
		const placeAt = ({ clientX, clientY }: PointerEvent) => {
			const area = list.getBoundingClientRect();
			const x = clientX - area.left;
			const y = clientY - area.top;
			const rows = [...list.querySelectorAll<HTMLElement>(':scope > [data-movable]')].filter(
				(other) => !other.inert
			);
			const from = rows.indexOf(row);
			const to = rows.findIndex(
				({ offsetLeft: left, offsetTop: top, offsetWidth: width, offsetHeight: height }) =>
					x >= left && x < left + width && y >= top && y < top + height
			);
			if (from === -1 || to === -1 || to === from) return undefined;
			const other = rows[to];
			// Past a taller one it would be over that again, and go back and forth
			if (other.offsetTop > row.offsetTop) {
				if (y < other.offsetTop + other.offsetHeight - row.offsetHeight) return undefined;
			} else if (other.offsetTop < row.offsetTop && y > other.offsetTop + row.offsetHeight) {
				return undefined;
			}
			return to;
		};

		const onpointermove = async (moving: PointerEvent) => {
			if (moving.pointerId !== event.pointerId) return;
			if (!dragged) {
				if (Math.hypot(moving.clientX - start.x, moving.clientY - start.y) < STRAY) return;
				dragged = true;
				row.dataset.dragging = '';
			}
			const to = placeAt(moving);
			if (to !== undefined) {
				onmove(to);
				await tick();
				if (drag?.signal.aborted) return;
			}
			follow(moving);
		};

		const end = (ending?: PointerEvent) => {
			if (ending && ending.pointerId !== event.pointerId) return;
			drag?.abort();
		};

		drag?.abort();
		drag = new AbortController();
		const { signal } = drag;
		signal.addEventListener('abort', () => {
			const { translate } = row.style;
			row.style.translate = '';
			delete row.dataset.dragging;
			if (!translate) return;
			if (!isStill()) row.animate({ translate: [translate, '0px 0px'] }, 160);
			moved = `${text || m.answer_text()}, ${index + 1} / ${count}`;
		});
		// On the window, as taking the answer to another place in the page ends any capture
		addEventListener('pointermove', onpointermove, { signal });
		addEventListener('pointerup', end, { signal });
		addEventListener('pointercancel', end, { signal });
	}
</script>

<button
	bind:this={grip}
	type="button"
	class="grip"
	popovertarget={id}
	style:anchor-name="--{id}"
	title={m.change_order()}
	aria-label="{m.change_order()}: {text || index + 1}"
	{onkeydown}
	{onpointerdown}
	onclick={(event) => {
		if (dragged && event.detail > 0) event.preventDefault();
	}}
>
	<Grip height="1.25em" />
</button>
<div {id} bind:this={menu} popover="auto" class="menu" style:position-anchor="--{id}">
	<button
		type="button"
		disabled={index === 0}
		onclick={() => {
			menu?.hidePopover();
			move(index - 1);
		}}
	>
		<ArrowUpward height="1.1em" />{m.move_up()}
	</button>
	<button
		type="button"
		disabled={index === count - 1}
		onclick={() => {
			menu?.hidePopover();
			move(index + 1);
		}}
	>
		<ArrowDownward height="1.1em" />{m.move_down()}
	</button>
</div>
<span class="sr-only" role="status">{moved}</span>

<style>
	.grip {
		position: relative;
		appearance: none;
		display: flex;
		align-items: center;
		flex: none;
		/* The dots are narrow, and their picture isn't */
		margin-inline: -0.25em;
		padding: 0.15em 0;
		border: none;
		border-radius: 0.3em;
		background: none;
		color: inherit;
		font: inherit;
		cursor: grab;
		/* A finger on it drags the answer, not the page */
		touch-action: none;
		-webkit-user-select: none;
		user-select: none;
		-webkit-touch-callout: none;
	}

	/* More of it to hit with a finger than its drawing */
	.grip::after {
		content: '';
		position: absolute;
		inset: -0.5em -0.3em;
	}

	.grip:focus-visible {
		outline: 2px solid currentColor;
		outline-offset: 1px;
	}

	:global([data-movable][data-dragging]) {
		z-index: 2;
	}

	:global([data-dragging]) .grip,
	:global(html:has([data-dragging])) {
		cursor: grabbing;
	}

	.menu {
		position: fixed;
		inset: unset;
		position-area: bottom span-right;
		position-try-fallbacks: flip-block;
		margin: 0.3em 0;
		padding: 0.4em;
		flex-direction: column;
		background: var(--surface-raised);
		border: 1px solid var(--outline);
		border-radius: 0.6em;
		color: var(--on-surface);
		font-size: 0.9em;
		font-weight: normal;
	}

	.menu:popover-open {
		display: flex;
	}

	.menu:dir(rtl) {
		position-area: bottom span-left;
	}

	.menu button {
		appearance: none;
		display: flex;
		align-items: center;
		gap: 0.5em;
		padding: 0.45em 0.7em;
		border: none;
		border-radius: 0.4em;
		background: none;
		color: inherit;
		font: inherit;
		cursor: pointer;
	}

	.menu button:disabled {
		opacity: 0.4;
		cursor: default;
	}

	.menu button:enabled:where(:hover, :focus-visible) {
		background: var(--hover);
	}
</style>
