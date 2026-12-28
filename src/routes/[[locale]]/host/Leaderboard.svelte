<script lang="ts">
	import { onMount } from 'svelte';
	import { flip } from 'svelte/animate';
	import { fly } from 'svelte/transition';
	import LeaderboardRecord from '$lib/game/LeaderboardRecord.svelte';
	import MorePlaces from '$lib/game/MorePlaces.svelte';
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

	let rows = $derived(Math.min(SHOWN, Math.max(1, current.length)));
	let more = $derived(current.length - rows);
	let displayed = $derived(open ? current : (settled ? current : prior).slice(0, SHOWN));

	// Rows brought in by the host opening the list are simply there.
	let duration = $derived(open ? 0 : 3000);
	let delay = $derived(open ? 0 : 1000);

	// The list opens on the places it adds, as the ones before them were already up.
	function showAdded(list: HTMLElement) {
		const added = list.querySelector(`.place:nth-child(${rows + 1})`);
		if (!open || !added) return;
		list.scrollTop = added.getBoundingClientRect().top - list.getBoundingClientRect().top;
	}

	onMount(async () => {
		await new Promise((r) => requestAnimationFrame(r));
		settled = true;
	});
</script>

<HostLayout bind:bindableGameInfo {gameInfo} {onlock} {onnext}>
	<TextBar {onnext} text={m.scores()} showNext={true} heading={true} />
	<div class="stage">
		<div class="board" style:--rows={rows}>
			<div class="list" class:open {@attach showAdded}>
				<!-- The places stay put while the names move between them. -->
				<div class="column">
					{#each { length: open ? current.length : rows }, index (index)}
						<div class="place">{index + 1}</div>
					{/each}
				</div>
				<div class="column">
					{#each displayed as [name, score] (name)}
						<div animate:flip={{ duration, delay }} transition:fly={{ duration, delay, y: '200%' }}>
							<LeaderboardRecord {name} {score} {duration} {delay} />
						</div>
					{/each}
				</div>
			</div>
			{#if more > 0}
				<div class="more"><MorePlaces count={more} bind:open /></div>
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

	.list {
		height: calc(var(--rows) * (var(--row) + var(--gap)) - var(--gap));
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: 0.7em;
	}

	/* Cut partway through a row, so a list that scrolls looks like it does. */
	.list.open {
		height: calc((var(--rows) - 0.4) * (var(--row) + var(--gap)));
		overflow-y: auto;
		padding-inline-end: 0.4em;
		margin-bottom: calc(0.4 * var(--row) - 0.6 * var(--gap));
	}

	@media (prefers-reduced-motion: no-preference) {
		.list.open {
			scroll-behavior: smooth;
		}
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

	.place {
		display: grid;
		place-items: center end;
		font-family: var(--alternative-font);
		font-weight: 800;
		font-variant-numeric: tabular-nums;
		color: var(--on-surface-variant);
	}
</style>
