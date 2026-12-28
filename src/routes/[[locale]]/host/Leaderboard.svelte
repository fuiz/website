<script lang="ts">
	import { onMount } from 'svelte';
	import { flip } from 'svelte/animate';
	import { fly } from 'svelte/transition';
	import LeaderboardRecord from '$lib/game/LeaderboardRecord.svelte';
	import TextBar from '$lib/game/TextBar.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import HostLayout from '$lib/question-types/host/HostLayout.svelte';
	import type { BindableGameInfo, SharedGameInfo } from '$lib/question-types/host/types';

	let {
		bindableGameInfo = $bindable(),
		gameInfo,
		final,
		prior,
		current,
		onlock,
		onnext
	}: {
		bindableGameInfo: BindableGameInfo;
		gameInfo: SharedGameInfo;
		final: boolean;
		prior: [string, number][];
		current: [string, number][];
		onlock?: (locked: boolean) => void;
		onnext?: () => void;
	} = $props();

	/** More rows than this are too small to read across a room; every player sees
	 *  their own place on their phone. */
	const SHOWN = 8;

	// svelte-ignore state_referenced_locally
	let displayed = $state<[string, number][]>(prior.slice(0, SHOWN));

	let rows = $derived(Math.min(SHOWN, Math.max(1, current.length)));
	let more = $derived(current.length - rows);

	let displayed_final = $state(false);

	const duration = 3000,
		delay = 1000;

	onMount(async () => {
		await new Promise((r) => requestAnimationFrame(r));
		displayed = current.slice(0, SHOWN);
		await new Promise((r) => requestAnimationFrame(r));
		displayed_final = final;
	});
</script>

<HostLayout bind:bindableGameInfo {gameInfo} {onlock} {onnext}>
	<TextBar {onnext} text={m.scores()} showNext={true} heading={true} />
	<div class="stage">
		<div class="board" style:--rows={rows}>
			<!-- The places stay put while the names move between them. -->
			<div class="column">
				{#each { length: rows }, index (index)}
					<div class="place">{index + 1}</div>
				{/each}
			</div>
			<div class="column entries">
				{#each displayed as [name, score], index (name)}
					<div animate:flip={{ duration, delay }} transition:fly={{ duration, delay, y: '200%' }}>
						<LeaderboardRecord {name} {score} {index} final={displayed_final} {duration} {delay} />
					</div>
				{/each}
			</div>
			{#if more > 0}
				<div class="more">{m.and_more({ count: more })}</div>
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
		font-size: min(2em, 5cqw, calc(100cqh / (var(--rows) * 2.7 + 2.5)));
		width: min(100%, 32em);
		padding: 0.5em;
		box-sizing: border-box;
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: 0.7em;
	}

	.column {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		grid-auto-rows: var(--row);
		gap: var(--gap);
		align-content: start;
	}

	.entries {
		height: calc(var(--rows) * (var(--row) + var(--gap)) - var(--gap));
	}

	.more {
		grid-column: 2;
		text-align: center;
		font-size: 0.7em;
		color: var(--on-surface-variant);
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
