<script lang="ts">
	import { backOut } from 'svelte/easing';
	import { scale } from 'svelte/transition';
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

	const interactive = $derived(selectable || onkick !== undefined);
</script>

{#each players as [player, selected], index (player)}
	<button
		data-name={player}
		class="player"
		class:kickable={onkick !== undefined && !selectable}
		class:selected
		disabled={!interactive}
		title={onkick !== undefined && !selectable ? m.remove_player({ name: player }) : undefined}
		aria-label={onkick !== undefined && !selectable
			? m.remove_player({ name: player })
			: undefined}
		onclick={() => {
			if (selectable) {
				if (!selected && players.filter(([, s]) => s).length >= (max ?? players.length)) {
					return;
				}
				players[index][1] = !selected;
				onchoose?.(players.filter(([, sel]) => sel).map(([name]) => name));
				return;
			}
			onkick?.(player);
		}}
		transition:scale={{ duration: 300, easing: backOut }}
	>
		<bdi>{player}</bdi>
	</button>
{/each}
{#if players.length < exactCount}
	<div class="player">
		{m.more({
			count: exactCount - players.length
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
			color 100ms linear,
			background 100ms linear;
	}
	.player:not(:disabled) {
		cursor: pointer;
	}
	.player.selected {
		background: var(--on-surface);
		color: var(--surface);
	}
	.kickable:hover,
	.kickable:focus-visible {
		background: color-mix(in srgb, var(--surface-container-high) 80%, red);
		text-decoration: line-through;
	}
</style>
