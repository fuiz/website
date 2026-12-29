<script lang="ts">
	import { onMount } from 'svelte';
	import { prefersReducedMotion } from 'svelte/motion';
	import { browser } from '$app/environment';
	import { cameBack } from '$lib/game/cameBack';
	import MorePlaces from '$lib/game/MorePlaces.svelte';
	import { NAME_DELAY, type Placed, podiumReveal, type Standings } from '$lib/game/podium';
	import TextBar from '$lib/game/TextBar.svelte';
	import { formatNumber } from '$lib/numbers';
	import * as m from '$lib/paraglide/messages.js';
	import HostLayout from '$lib/question-types/host/HostLayout.svelte';
	import type { BindableGameInfo, SharedGameInfo } from '$lib/question-types/host/types';
	import FitText, { fitMetrics } from '$lib/ui/FitText.svelte';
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

	/** Names on the same place are set in one size. */
	const metricsOf = (place: number) =>
		fitMetrics(blocks.filter((block) => block.place === place).map(({ name }) => name));

	/** Whether everyone is up already, with nothing left to reveal. */
	const still = prefersReducedMotion.current || (browser && document.hidden) || cameBack();

	/** Where the names are on the scores, when the quiz is ended there: their order is known, so
	 *  there is nothing to reveal, and they step onto the podium together. This component is
	 *  made while the last screen is still up. */
	const leaders = new Map(
		browser && !still
			? [...document.querySelectorAll<HTMLElement>('[data-leader]')].map((element) => [
					element.dataset.leader,
					{
						box: element.getBoundingClientRect(),
						size: parseFloat(getComputedStyle(element).fontSize)
					}
				])
			: []
	);
	const carried = leaders.size > 0;
	const CARRY_MS = 600;

	function stepUp(who: HTMLElement, name: string) {
		const from = leaders.get(name);
		const text = who.querySelector('.name .text');
		if (!from || !text) return;
		const to = who.getBoundingClientRect();
		const at = text.getBoundingClientRect();
		const scale = from.size / parseFloat(getComputedStyle(text).fontSize);
		const x = from.box.left + from.box.width / 2 - (to.left + to.width / 2);
		const y = from.box.top + from.box.height / 2 - (at.top + at.height / 2);
		who.animate(
			[
				{
					transformOrigin: `center ${at.top + at.height / 2 - to.top}px`,
					transform: `translate(${x}px, ${y}px) scale(${scale})`
				},
				{ transformOrigin: `center ${at.top + at.height / 2 - to.top}px`, transform: 'none' }
			],
			{ duration: CARRY_MS, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' }
		);
	}

	let reveal = $derived(podiumReveal(standings));
	let blocks = $derived(reveal.blocks.map((block) => (carried ? { ...block, at: 0 } : block)));
	let below = $derived(reveal.below);
	let rest = $derived(carried ? CARRY_MS / 2 : reveal.rest);
	// A button takes as much room as the one name it would hide.
	let named = $derived(below.length === NAMED + 1 ? NAMED + 1 : NAMED);
	let more = $derived(below.length - named);

	let open = $state(false);
	const setOpen = (value: boolean) => {
		open = value;
	};

	// Read out once everyone is up, or it would give away the winner first.
	let revealed = $state(false);
	onMount(() => {
		const timer = setTimeout(
			() => {
				revealed = true;
			},
			still ? 0 : rest
		);
		return () => clearTimeout(timer);
	});

	const points = (score: number) => formatNumber(score);
</script>

{#snippet chips(places: Placed[])}
	{#each places as { name, score, place }, index (index)}
		<div class="chip">
			{#if score > 0}<span class="rank">{place + 1}</span>{/if}
			<bdi class="chip-name">{name}</bdi>
			<span class="chip-score">{points(score)}</span>
		</div>
	{/each}
{/snippet}

<HostLayout bind:bindableGameInfo {gameInfo} {onlock} {onnext} long={open}>
	<div class="screen" class:still class:carried>
		<div class="next"><TextBar {onnext} text="" showNext={true} /></div>
		<div class="stage">
			<ol class="podium" style:--blocks={Math.max(3, blocks.length)} aria-label={m.scores()}>
				<!-- The winner in the middle, then left and right in turn, outwards. -->
				{#each blocks as { name, score, place, at }, index (index)}
					<li
						class="place place-{place + 1}"
						style:order={index % 2 ? -index : index}
						style:--at="{at}ms"
						style:--name-at="{at + NAME_DELAY}ms"
					>
						{#if revealed}
							<span class="for-screen-readers" data-spoken>{place + 1}. {name}: {points(score)}</span>
						{/if}
						<div class="who" aria-hidden="true" {@attach (who) => stepUp(who, name)}>
							{#if place === 0}
								<div class="crown"><Crown height="1em" width="1em" aria-hidden="true" /></div>
							{/if}
							<div class="name" dir="auto"><FitText text={name} metrics={metricsOf(place)} contained={false} /></div>
							<div class="score">{points(score)}</div>
						</div>
						<div class="rise" aria-hidden="true">
							<div class="block">{place + 1}</div>
						</div>
					</li>
				{/each}
			</ol>
		</div>
		{#if below.length > 0}
			<div class="rest" style:--at="{rest}ms">
				<div class="chips" class:held={open}>
					{@render chips(below.slice(0, named))}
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
		--width: min(16.8em, (100cqw - (var(--blocks) - 1) * var(--gap) - 1.6em) / var(--blocks));
		height: 100%;
		margin: 0;
		padding: 0;
		list-style: none;
		display: flex;
		justify-content: center;
		align-items: flex-end;
		gap: var(--gap);
	}

	.for-screen-readers {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

	.place {
		position: relative;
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
	}

	.place-2 {
		--height: 36cqh;
		--color: #c3c8d1;
		--edge: #8c929e;
		--ink: #2b2f38;
		--name: 1.8em;
	}

	.place-3 {
		--height: 24cqh;
		--color: #d9925a;
		--edge: #a5622f;
		--ink: #3d1f08;
		--name: 1.8em;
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

		/* The winner's name gets as small as its block is narrow; the others stay below that. */
		.place-2,
		.place-3 {
			--name: 1.1em;
		}

		.rest {
			font-size: 0.8em;
		}
	}

	/* The points follow, or they would lie over the next name on the way. */
	.carried .score {
		animation: appear 0.3s var(--ease-out) 0.25s backwards;
	}

	/* The names come from the scores, over the blocks. */
	.carried .who {
		position: relative;
		z-index: 1;
		animation: none;
	}

	.still :is(.block, .who, .crown, .rest) {
		animation: none;
	}
</style>
