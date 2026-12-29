<script lang="ts">
	import { onMount } from 'svelte';
	import { prefersReducedMotion } from 'svelte/motion';
	import { innerHeight } from 'svelte/reactivity/window';
	import { browser } from '$app/environment';
	import { leave } from '$lib/animation/leave';
	import EmptyState from '$lib/feedback/EmptyState.svelte';
	import { cameBack } from '$lib/game/cameBack';
	import LeaderboardRecord from '$lib/game/LeaderboardRecord.svelte';
	import MorePlaces from '$lib/game/MorePlaces.svelte';
	import { HOLD_MS, MOVE_MS, standingsMoves } from '$lib/game/standings';
	import TextBar from '$lib/game/TextBar.svelte';
	import { formatNumber } from '$lib/numbers';
	import * as m from '$lib/paraglide/messages.js';
	import HostLayout from '$lib/question-types/host/HostLayout.svelte';
	import type { BindableGameInfo, SharedGameInfo } from '$lib/question-types/host/types';
	import Podium from '~icons/ui/podium';

	let {
		bindableGameInfo = $bindable(),
		gameInfo,
		prior,
		current,
		leaves,
		onlock,
		onnext
	}: {
		bindableGameInfo: BindableGameInfo;
		gameInfo: SharedGameInfo;
		prior: [string, number][];
		current: [string, number][];
		/** Whether it fades off the next screen, rather than its names going there. */
		leaves: boolean;
		onlock?: (locked: boolean) => void;
		onnext?: () => void;
	} = $props();

	/** More rows than this are too small to read across a room; every player sees
	 *  their own place on their phone. */
	const SHOWN = 8;
	/** On a phone held sideways, where eight would be too small to read at all. */
	const SHOWN_SHORT = 5;
	let shown = $derived((innerHeight.current ?? Infinity) < 480 ? SHOWN_SHORT : SHOWN);

	let open = $state(false);

	/** Whether everything is in its place already, rather than on its way there. */
	let still = $state(prefersReducedMotion.current || (browser && document.hidden) || cameBack());
	const setOpen = (value: boolean) => {
		still = true;
		open = value;
	};

	// Also so that rows a turned phone brings back don't move in once more.
	onMount(() => {
		const timer = setTimeout(
			() => {
				still = true;
			},
			HOLD_MS + MOVE_MS + 300
		);
		return () => clearTimeout(timer);
	});

	// A button takes as much room as the one row it would hide.
	let rows = $derived(
		current.length === shown + 1 ? shown + 1 : Math.min(shown, Math.max(1, current.length))
	);
	let more = $derived(current.length - rows);
	let moves = $derived(standingsMoves(prior, current, open ? current.length : rows));

	// After the first question there is no earlier order to look at first: the rows are simply
	// put up, one after the other.
	let arriving = $derived(!still && prior.length === 0);
	let moving = $derived(!still && prior.length > 0);
</script>

<div class="screen" out:leave|global={{ when: () => leaves }}>
<HostLayout bind:bindableGameInfo {gameInfo} {onlock} {onnext} long={open}>
	<TextBar {onnext} text={m.scores()} showNext={true} heading={true} />
	{#if current.length === 0}
		<div class="nobody" data-spoken><EmptyState icon={Podium} title={m.no_points_yet()} quiet /></div>
	{:else}
	<div class="stage" class:short={!open}>
		<div class="board" style:--rows={rows}>
			<!-- Read row by row, and at once rather than while the points are counting up. -->
			<ol class="for-screen-readers" aria-label={m.scores()}>
				{#each moves.next as { name, score }, index (name)}
					<li data-spoken={index < 3 ? '' : undefined}>
						{score > 0 ? `${moves.places[index].now}. ` : ''}{name}: {formatNumber(score)}
					</li>
				{/each}
			</ol>
			<div
				class={['list', { arriving, moving }]}
				style:--hold="{HOLD_MS}ms"
				style:--moving="{MOVE_MS}ms"
			>
				<!-- The places stay put while the names move between them. -->
				<div class="column places" class:unplaced={(current[0]?.[1] ?? 0) === 0} aria-hidden="true">
					{#each moves.places as { before, now }, index (index)}
						<div class="place" style:--turn={index}>
							<span class:turned={moving && before !== now}>{now}</span>
							{#if moving && before !== now}<span class="last">{before}</span>{/if}
						</div>
					{/each}
				</div>
				<div class="column names" aria-hidden="true">
					{#each moves.next as { name, score, before, by }, index (name)}
						<div class={['row', { travels: by !== 0 }]} style:--by={by} style:--turn={index}>
							<LeaderboardRecord
								{name}
								{score}
								from={moving ? before : score}
								duration={still ? 0 : MOVE_MS}
								delay={still ? 0 : HOLD_MS}
							/>
						</div>
					{/each}
					{#if moving}
						<!-- They end up out of sight, under the last row. -->
						{#each moves.gone as { name, score, before, by } (name)}
							<div class="row travels" style:--by={by}>
								<LeaderboardRecord {name} {score} from={before} duration={still ? 0 : MOVE_MS} delay={still ? 0 : HOLD_MS} />
							</div>
						{/each}
					{/if}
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
	{/if}
</HostLayout>
</div>

<style>
	.nobody {
		flex: 1;
		display: grid;
		place-items: center;
		font-size: 1.4em;
	}

	.screen {
		height: 100%;
	}

	/* On its way out, over the next screen, by the attribute it has until it is gone. */
	.screen:global([inert]) {
		position: fixed;
		inset: 0;
		z-index: 5;
	}

	.stage {
		position: relative;
		flex: 1;
		min-height: 0;
		container-type: size;
		display: grid;
		place-items: center;
	}

	/* Names come in from below, and mustn't pass over the button under the list. */
	.short .list {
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

	/* Whoever climbs furthest passes over the rest, so a name on its way up can be read. */
	.names {
		isolation: isolate;
	}

	.moving .row {
		position: relative;
		z-index: var(--by);
	}

	.moving {
		animation: appear var(--appear) var(--ease-out);
	}

	.moving .travels {
		animation: travel var(--moving) var(--ease-out) var(--hold) backwards;
	}

	/* A rim in the page's colour, or rows on top of each other would run together. */
	.moving .travels::before {
		content: '';
		position: absolute;
		inset: -0.12em;
		z-index: -1;
		border-radius: 0.7em;
		background: var(--surface);
		opacity: 0;
		animation: rim var(--moving) linear var(--hold) backwards;
	}

	.moving .turned {
		animation: appear 150ms linear calc(var(--hold) + 150ms) backwards;
	}

	.last {
		opacity: 0;
		animation: leave 150ms linear var(--hold) backwards;
	}

	.arriving :is(.row, .place) {
		animation: arrive var(--appear) var(--ease-out) calc(var(--turn) * 30ms) backwards;
	}

	@keyframes travel {
		from {
			transform: translateY(calc(var(--by) * (var(--row) + var(--gap))));
		}
	}

	@keyframes rim {
		0%,
		70% {
			opacity: 1;
		}
	}

	@keyframes appear {
		from {
			opacity: 0;
		}
	}

	@keyframes leave {
		from {
			opacity: 1;
		}
	}

	@keyframes arrive {
		from {
			opacity: 0;
			transform: translateY(0.5em);
		}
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
		grid-template-areas: 'place';
		place-items: center end;
		font-family: var(--alternative-font);
		font-weight: 800;
		font-variant-numeric: tabular-nums;
		color: var(--on-surface-variant);
	}

	.place > * {
		grid-area: place;
	}
</style>
