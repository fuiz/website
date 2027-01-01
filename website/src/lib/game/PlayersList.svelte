<script lang="ts">
	import { tick } from 'svelte';
	import { cubicOut } from 'svelte/easing';
	import { prefersReducedMotion } from 'svelte/motion';
	import { scale } from 'svelte/transition';
	import { formatNumber } from '$lib/language/numbers';
	import * as m from '$lib/paraglide/messages.js';

	let {
		players = $bindable(),
		selectable = false,
		max = undefined,
		exactCount,
		onchoose,
		onkick
	}: {
		players: [string, boolean][];
		selectable?: boolean;
		max?: undefined | number;
		exactCount: number;
		onchoose?: (players: string[]) => void;
		onkick?: (name: string) => void;
	} = $props();

	/** For how long after the names move a click may have been meant for another one. */
	const MOVED_MS = 400;
	/** How long a tapped name waits for the second tap that removes it. */
	const ARMED_MS = 3000;

	let movedAt = 0;
	let enteredAt = 0;
	/** The name the mouse was moved to. One that comes up or slides under a mouse at rest, like
	 *  where the game was just started from, is not crossed out before the whole room. */
	let pointed = $state<string>();
	/** The name tapped once. A finger can't point first, and taps names by mistake. */
	let armed = $state<string>();

	$effect.pre(() => {
		void players;
		movedAt = performance.now();
	});

	$effect(() => {
		if (armed === undefined) return;
		const timer = setTimeout(() => {
			armed = undefined;
		}, ARMED_MS);
		return () => clearTimeout(timer);
	});

	async function kick(event: MouseEvent & { currentTarget: HTMLElement }, player: string) {
		const kind = event instanceof PointerEvent ? event.pointerType : '';
		if (kind === 'touch' && armed !== player) {
			armed = player;
			return;
		}
		// Someone joining can slide another name under a pointer about to click
		const slidUnder = enteredAt >= movedAt && performance.now() - movedAt < MOVED_MS;
		if (kind === 'mouse' && (slidUnder || pointed !== player)) {
			pointed = player;
			return;
		}

		const button = event.currentTarget;
		// In a crowd, the names past what fits are there but hidden
		const next = [button.nextElementSibling, button.previousElementSibling].find(
			(other) => other !== null && getComputedStyle(other).visibility !== 'hidden'
		);
		const byKeyboard = button.matches(':focus-visible');
		armed = undefined;
		pointed = undefined;
		onkick?.(player);
		await tick();
		if (byKeyboard && next instanceof HTMLElement) next.focus();
	}

	const interactive = $derived(selectable || onkick !== undefined);
</script>

{#each players as [player, selected], index (player)}
	<button
		type="button"
		data-name={player}
		class={['player', {
			kickable: onkick !== undefined && !selectable,
			selected,
			armed: armed === player || pointed === player
		}]}
		disabled={!interactive}
		title={onkick !== undefined && !selectable ? m.remove_player({ name: player }) : undefined}
		aria-label={onkick !== undefined && !selectable
			? m.remove_player({ name: player })
			: undefined}
		onpointerenter={() => (enteredAt = performance.now())}
		onpointermove={({ pointerType, movementX, movementY }) => {
			if (pointerType !== 'touch' && (movementX || movementY)) pointed = player;
		}}
		onpointerleave={() => {
			if (pointed === player) pointed = undefined;
		}}
		onclick={(event) => {
			if (selectable) {
				if (!selected && players.filter(([, s]) => s).length >= (max ?? players.length)) {
					return;
				}
				players[index][1] = !selected;
				onchoose?.(players.filter(([, sel]) => sel).map(([name]) => name));
				return;
			}
			void kick(event, player);
		}}
		in:scale={{ start: 0.7, duration: prefersReducedMotion.current ? 0 : 220, easing: cubicOut }}
		out:scale={{ start: 0.7, duration: prefersReducedMotion.current ? 0 : 120, easing: cubicOut }}
	>
		<bdi>{player}</bdi>
	</button>
{/each}
{#if players.length < exactCount}
	<div class="player">
		{m.more({
			count: exactCount - players.length,
			shown: formatNumber(exactCount - players.length)
		})}
	</div>
{/if}

<style>
	.player {
		background: var(--surface-container-high);
		border: none;
		padding: 0.3em 0.6em;
		border-radius: 0.6em;
		font-family: inherit;
		font-size: inherit;
		font-weight: bold;
		/* The same height whatever the script, as some fonts stand taller. */
		line-height: 1.25;
		word-break: break-word;
		color: inherit;
		cursor: default;
		transition:
			color var(--quick) var(--ease-out),
			background var(--quick) var(--ease-out);
	}
	.player:not(:disabled) {
		cursor: pointer;
	}
	.player.selected {
		background: var(--on-surface);
		color: var(--surface);
	}
	.kickable.armed,
	.kickable:focus-visible {
		background: color-mix(in srgb, var(--surface-container-high) 80%, red);
		text-decoration: line-through;
	}
	.player:focus-visible {
		outline: 2px solid var(--primary-ink);
		outline-offset: 2px;
	}
</style>
