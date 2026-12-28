<script lang="ts">
	import MorePlaces from '$lib/game/MorePlaces.svelte';
	import { NAME_DELAY, podiumReveal, type Standings } from '$lib/game/podium';
	import TextBar from '$lib/game/TextBar.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { getLocale } from '$lib/paraglide/runtime';
	import HostLayout from '$lib/question-types/host/HostLayout.svelte';
	import type { BindableGameInfo, SharedGameInfo } from '$lib/question-types/host/types';
	import FitText from '$lib/ui/FitText.svelte';
	import Crown from '~icons/custom/crown';

	let {
		bindableGameInfo = $bindable(),
		gameInfo,
		standings,
		onlock,
		onnext
	}: {
		bindableGameInfo: BindableGameInfo;
		gameInfo: SharedGameInfo;
		standings: Standings;
		onlock?: (locked: boolean) => void;
		onnext?: () => void;
	} = $props();

	/** How many of the places below the blocks are named. Every player sees their
	 *  own on their phone. */
	const NAMED = 4;

	let reveal = $derived(podiumReveal(standings.length));
	let blocks = $derived(standings.slice(0, reveal.blocks.length));
	let below = $derived(standings.slice(blocks.length));
	let more = $derived(below.length - NAMED);

	let open = $state(false);
	const setOpen = (value: boolean) => {
		open = value;
	};

	const points = (score: number) => score.toLocaleString(getLocale());
</script>

{#snippet chips(places: Standings)}
	{#each places as [name, score], index (index)}
		<div class="chip">
			<span class="rank">{blocks.length + index + 1}</span>
			<bdi class="chip-name">{name}</bdi>
			<span class="chip-score">{points(score)}</span>
		</div>
	{/each}
{/snippet}

<HostLayout bind:bindableGameInfo {gameInfo} {onlock} {onnext} long={open}>
	<div class="screen">
		<div class="next"><TextBar {onnext} text="" showNext={true} /></div>
		<div class="stage">
			<ol class="podium" aria-label={m.scores()}>
				{#each blocks as [name, score], place (place)}
					<li class="place place-{place + 1}" style:--at="{reveal.blocks[place]}ms" style:--name-at="{reveal.blocks[place] + NAME_DELAY}ms">
						<div class="who">
							{#if place === 0}
								<div class="crown"><Crown height="1em" width="1em" aria-hidden="true" /></div>
							{/if}
							<div class="name" dir="auto"><FitText text={name} contained={false} /></div>
							<div class="score">{points(score)}</div>
						</div>
						<div class="rise">
							<div class="block">{place + 1}</div>
						</div>
					</li>
				{/each}
			</ol>
		</div>
		{#if below.length > 0}
			<div class="rest" style:--at="{reveal.rest}ms">
				<div class="chips" class:held={open}>
					{@render chips(below.slice(0, NAMED))}
					{#if more > 0}
						<MorePlaces count={more} bind:open={() => false, setOpen} />
					{/if}
				</div>
				{#if open}
					<div class="chips all">
						{@render chips(below)}
						<div class="close"><MorePlaces count={more} bind:open /></div>
					</div>
				{/if}
			</div>
		{/if}
	</div>
</HostLayout>

<style>
	.screen {
		position: relative;
		flex: 1;
		min-height: 0;
		display: flex;
		flex-direction: column;
		padding-bottom: 1em;
	}

	/* Over the corner, beside the crown, so the podium has the full height. */
	.next {
		position: absolute;
		inset-block-start: 0;
		inset-inline-end: 0;
		z-index: 1;
	}

	.stage {
		flex: 1;
		min-height: 0;
		container-type: size;
	}

	/* Listed from the winner down, and standing with the winner in the middle. */
	.podium {
		--gap: min(0.7em, 2cqw);
		--width: min(16.8em, (100cqw - 2 * var(--gap) - 1.6em) / 3);
		height: 100%;
		margin: 0;
		padding: 0;
		list-style: none;
		display: flex;
		justify-content: center;
		align-items: flex-end;
		gap: var(--gap);
	}

	.place {
		width: var(--width);
		display: flex;
		flex-direction: column;
	}

	.place-1 {
		--height: 50cqh;
		--color: var(--reward);
		--edge: var(--reward-edge);
		--ink: var(--on-reward);
		--name: 2.8em;
		order: 2;
	}

	.place-2 {
		--height: 36cqh;
		--color: #c3c8d1;
		--edge: #8c929e;
		--ink: #2b2f38;
		--name: 1.8em;
		order: 1;
	}

	.place-3 {
		--height: 24cqh;
		--color: #d9925a;
		--edge: #a5622f;
		--ink: #3d1f08;
		--name: 1.8em;
		order: 3;
	}

	/* The block comes up out of the floor. */
	.rise {
		--lip: min(0.45em, 1.5cqh);
		height: var(--height);
		padding-bottom: var(--lip);
		box-sizing: border-box;
		overflow: clip;
	}

	.block {
		height: 100%;
		box-sizing: border-box;
		display: grid;
		place-items: center;
		border: 3px solid var(--edge);
		border-radius: min(1em, 3cqw);
		background: var(--color);
		box-shadow: 0 var(--lip) 0 var(--edge);
		color: var(--ink);
		font-family: var(--alternative-font);
		font-weight: 800;
		font-size: calc(min(var(--height), var(--width)) * 0.5);
		line-height: 1;
		animation: rise 0.7s var(--ease-out) var(--at) backwards;
	}

	/* Who it is comes once the block is up. */
	.who {
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
		padding-bottom: min(0.4em, 2cqh);
		animation: appear 0.4s var(--ease-pop) var(--name-at) backwards;
	}

	.name {
		--fit-width: var(--width);
		--fit-height: 21cqh;
		--fit-advance: 0.68;
		--fit-line-height: 1.1;
		--fit-min: 0.7em;
		--fit-max: var(--name);
		width: 100%;
		font-weight: 700;
		text-wrap: balance;
	}

	.score {
		font-family: var(--alternative-font);
		font-weight: 700;
		font-size: min(calc(var(--name) * 0.66), 6cqh, 5.5cqw);
		line-height: 1.4;
		color: var(--on-surface-variant);
	}

	.crown {
		font-size: min(3.8em, 14cqh, 16cqw);
		line-height: 0;
		color: var(--reward);
		animation: crown 0.6s var(--ease-pop) calc(var(--name-at) + 0.25s) backwards;
	}

	/* The edge keeps gold readable on a light background. */
	.crown :global(svg) {
		overflow: visible;
		stroke: var(--reward-edge);
		stroke-width: 1.2;
		stroke-linejoin: round;
	}

	.rest {
		position: relative;
		padding: 0.9em 0.8em 0;
		animation: appear 0.4s var(--ease-out) var(--at) backwards;
	}

	.chips {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		align-items: center;
		gap: 0.5em;
	}

	/* The short list keeps its room, so the podium stays put while the whole list runs
	   on from there, off the bottom of the screen. */
	.held {
		visibility: hidden;
	}

	.all {
		position: absolute;
		inset-block-start: 0;
		inset-inline: 0;
		padding: inherit;
		padding-bottom: 1.5em;
	}

	.close {
		width: 100%;
		text-align: center;
	}

	.chip {
		max-width: 14em;
		box-sizing: border-box;
		display: flex;
		align-items: baseline;
		gap: 0.6em;
		padding: 0.45em 0.8em;
		border-radius: 0.6em;
		background: var(--surface-container);
		font-weight: 600;
	}

	.rank,
	.chip-score {
		font-family: var(--alternative-font);
		font-weight: 700;
	}

	.rank {
		color: var(--on-surface-variant);
	}

	.chip-name {
		min-width: 0;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	@keyframes rise {
		from {
			transform: translateY(110%);
		}
	}

	@keyframes appear {
		from {
			opacity: 0;
			transform: translateY(0.6em) scale(0.9);
		}
	}

	@keyframes crown {
		from {
			opacity: 0;
			transform: translateY(-80%) rotate(-18deg);
		}
	}

	@media (max-width: 600px) {
		/* Narrow blocks: leave room for wide letters, so a short name stays whole. */
		.name {
			--fit-advance: 0.8;
		}

		.rest {
			font-size: 0.8em;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.block,
		.who,
		.crown,
		.rest {
			animation: none;
		}
	}
</style>
