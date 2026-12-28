<script lang="ts">
	import { onMount } from 'svelte';
	import { flip } from 'svelte/animate';
	import { fly } from 'svelte/transition';
	import LeaderboardRecord from '$lib/game/LeaderboardRecord.svelte';
	import MorePlaces from '$lib/game/MorePlaces.svelte';
	import { sharedPlaces } from '$lib/game/podium';
	import TextBar from '$lib/game/TextBar.svelte';
	import * as m from '$lib/paraglide/messages.js';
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

	let settled = $state(false);
	let open = $state(false);
	const setOpen = (value: boolean) => {
		open = value;
	};

	// A button takes as much room as the one row it would hide.
	let rows = $derived(
		current.length === SHOWN + 1 ? SHOWN + 1 : Math.min(SHOWN, Math.max(1, current.length))
	);
	let more = $derived(current.length - rows);
	let places = $derived(sharedPlaces(current.map(([, score]) => score)));
	let displayed = $derived(open ? current : (settled ? current : prior).slice(0, rows));

	// Rows brought in by the host opening the list are simply there.
	let duration = $derived(open ? 0 : 3000);
	// After the first question there is no earlier order to look at first.
	let delay = $derived(open || prior.length === 0 ? 0 : 1000);

	onMount(async () => {
		await new Promise((r) => requestAnimationFrame(r));
		settled = true;
	});
</script>

<HostLayout bind:bindableGameInfo {gameInfo} {onlock} {onnext} long={open}>
	<TextBar {onnext} text={m.scores()} showNext={true} heading={true} />
	<div class="stage" class:settling={!open}>
		<div class="board" style:--rows={rows}>
			<div class="list">
				<!-- The places stay put while the names move between them. -->
				<div class="column">
					{#each { length: open ? current.length : rows }, index (index)}
						<!-- Everyone still on zero is level, so they have no place yet. -->
						<div class="place">{(current[index]?.[1] ?? 0) > 0 ? places[index] + 1 : '–'}</div>
					{/each}
				</div>
				<div class="column">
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
		font-size: min(2em, 5cqw, calc(100cqh / (var(--rows) * 2.7 + 3)));
		width: min(100%, 32em);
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

	.column {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		grid-auto-rows: var(--row);
		gap: var(--gap);
		align-content: start;
	}

	.more {
		margin-top: 1em;
		text-align: center;
		font-size: 0.7em;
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
