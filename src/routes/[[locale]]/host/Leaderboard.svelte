<script lang="ts">
	import { onMount } from 'svelte';
	import { flip } from 'svelte/animate';
	import { prefersReducedMotion } from 'svelte/motion';
	import { innerHeight } from 'svelte/reactivity/window';
	import { fly } from 'svelte/transition';
	import LeaderboardRecord from '$lib/game/LeaderboardRecord.svelte';
	import MorePlaces from '$lib/game/MorePlaces.svelte';
	import { sharedPlaces } from '$lib/game/podium';
	import TextBar from '$lib/game/TextBar.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { getLocale } from '$lib/paraglide/runtime';
	import HostLayout from '$lib/question-types/host/HostLayout.svelte';
	import type { BindableGameInfo, SharedGameInfo } from '$lib/question-types/host/types';

	let {
		bindableGameInfo = $bindable(),
		gameInfo,
		prior,
		current,
		onlock,
		onnext
	}: {
		bindableGameInfo: BindableGameInfo;
		gameInfo: SharedGameInfo;
		prior: [string, number][];
		current: [string, number][];
		onlock?: (locked: boolean) => void;
		onnext?: () => void;
	} = $props();

	/** More rows than this are too small to read across a room; every player sees
	 *  their own place on their phone. */
	const SHOWN = 8;
	/** On a phone held sideways, where eight would be too small to read at all. */
	const SHOWN_SHORT = 5;
	let shown = $derived((innerHeight.current ?? Infinity) < 480 ? SHOWN_SHORT : SHOWN);

	let settled = $state(false);
	let open = $state(false);
	const setOpen = (value: boolean) => {
		open = value;
	};

	// A button takes as much room as the one row it would hide.
	let rows = $derived(
		current.length === shown + 1 ? shown + 1 : Math.min(shown, Math.max(1, current.length))
	);
	let more = $derived(current.length - rows);
	let places = $derived(sharedPlaces(current.map(([, score]) => score)));
	let displayed = $derived(open ? current : (settled ? current : prior).slice(0, rows));

	// Rows brought in by the host opening the list are simply there.
	let still = $derived(open || prefersReducedMotion.current);
	let duration = $derived(still ? 0 : 3000);
	// After the first question there is no earlier order to look at first.
	let delay = $derived(still || prior.length === 0 ? 0 : 1000);

	onMount(async () => {
		await new Promise((r) => requestAnimationFrame(r));
		settled = true;
	});
</script>

<HostLayout bind:bindableGameInfo {gameInfo} {onlock} {onnext} long={open}>
	<TextBar {onnext} text={m.scores()} showNext={true} heading={true} />
	<div class="stage" class:settling={!open}>
		<div class="board" style:--rows={rows}>
			<!-- Read row by row, and at once rather than while the points are counting up. -->
			<ol class="for-screen-readers" aria-label={m.scores()}>
				{#each open ? current : current.slice(0, rows) as [name, score], index (name)}
					<li data-spoken={index < 3 ? '' : undefined}>
						{score > 0 ? `${places[index] + 1}. ` : ''}{name}: {score.toLocaleString(getLocale())}
					</li>
				{/each}
			</ol>
			<div class="list">
				<!-- The places stay put while the names move between them. -->
				<div class="column places" class:unplaced={(current[0]?.[1] ?? 0) === 0} aria-hidden="true">
					{#each { length: open ? current.length : Math.min(rows, current.length) }, index (index)}
						<!-- Everyone still on zero is level, so they have no place yet. -->
						<div class="place">{(current[index]?.[1] ?? 0) > 0 ? places[index] + 1 : ''}</div>
					{/each}
				</div>
				<div class="column" aria-hidden="true">
					{#each displayed as [name, score] (name)}
						<div animate:flip={{ duration, delay }} transition:fly={{ duration, delay, y: '200%' }}>
							<LeaderboardRecord {name} {score} {duration} {delay} />
						</div>
					{/each}
				</div>
				{#if open}
					<div class="more"><MorePlaces count={more} bind:open /></div>
				{/if}
			</div>
			{#if more > 0}
				<div class="more" class:held={open}>
					<MorePlaces count={more} bind:open={() => false, setOpen} />
				</div>
			{/if}
		</div>
	</div>
</HostLayout>

<style>
	.stage {
		position: relative;
		flex: 1;
		min-height: 0;
		container-type: size;
		display: grid;
		place-items: center;
	}

	/* Names come in from below, which mustn't make the page scroll. */
	.settling {
		overflow: clip;
	}

	/* Nor pass over the button under the list, on their way in or out. */
	.settling .list {
		overflow: clip;
		overflow-clip-margin: 0.15em;
	}

	/* As large as lets every row fit, each taking its height and the gap after it. */
	.board {
		--row: 2.3em;
		--gap: 0.4em;
		font-size: min(2.2em, 5cqw, calc(100cqh / (var(--rows) * 2.7 + 3)));
		/* With few rows, a name and its points would be a whole screen apart. */
		width: min(100%, 32em, max(70cqw, 26rem));
		padding: 0.5em;
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
	}

	/* Holds the height of the first rows, so the rest run on below without moving them. */
	.list {
		height: calc(var(--rows) * (var(--row) + var(--gap)) - var(--gap));
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-content: start;
		gap: 0.7em;
	}

	.for-screen-readers {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		list-style: none;
	}

	.column {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		grid-auto-rows: var(--row);
		gap: var(--gap);
		align-content: start;
	}

	.unplaced {
		display: none;
	}

	.unplaced + .column {
		grid-column: 1 / -1;
	}

	.more {
		margin-top: 1em;
		text-align: center;
		font-size: max(0.7em, 13px);
	}

	.list .more {
		grid-column: 1 / -1;
		margin: 0;
		padding-bottom: 1.5em;
	}

	.held {
		visibility: hidden;
	}

	.place {
		display: grid;
		place-items: center end;
		font-family: var(--alternative-font);
		font-weight: 800;
		font-variant-numeric: tabular-nums;
		color: var(--on-surface-variant);
	}
</style>
