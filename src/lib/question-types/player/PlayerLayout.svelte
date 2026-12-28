<script lang="ts">
	import { getContext } from 'svelte';
	import PointsFlight from '$lib/feedback/PointsFlight.svelte';
	import { getRecap, type RecapVerdict } from '$lib/feedback/recap/context';
	import RecapStrip from '$lib/feedback/recap/RecapStrip.svelte';
	import RecapView from '$lib/feedback/recap/RecapView.svelte';
	import NiceBackground from '$lib/layout/NiceBackground.svelte';
	import Topbar, { previousScore } from './Topbar.svelte';

	let {
		name,
		score = undefined,
		centered = false,
		pendingVerdict,
		celebrate = false,
		belowTopbar,
		children
	}: {
		name: string;
		score?: number;
		centered?: boolean;
		/** The verdict on the slide being shown, for the recap strip until the slide is over. */
		pendingVerdict?: RecapVerdict;
		/**
		 * Whether to celebrate a right answer. The screen floods with the
		 * correct colour from the screen's `.placard`, the points earned fly
		 * from it into the score, and the recap strip takes the streak.
		 */
		celebrate?: boolean;
		belowTopbar?: import('svelte').Snippet;
		children: import('svelte').Snippet;
	} = $props();

	const recap = getRecap();

	// The points this answer earned: what the score has come to since the last
	// screen of the game showed it. Taken before this screen's topbar records
	// the new score.
	const gameCode = getContext<(() => string) | undefined>('gameCode')?.();
	const before = previousScore(gameCode);
	// svelte-ignore state_referenced_locally
	const earned = score !== undefined && before !== undefined ? score - before : 0;

	// Where the colour floods from: the middle of the sign.
	let floodFrom = $state<string>();

	// Measured again on coming back from a past slide, which sets the sign
	// aside while it is open.
	function measureSign(node: HTMLElement) {
		if (!celebrate || viewing) return;
		const sign = node.querySelector('.placard')?.getBoundingClientRect();
		if (!sign) return;
		const box = node.getBoundingClientRect();
		floodFrom = `${sign.left + sign.width / 2 - box.left}px ${sign.top + sign.height / 2 - box.top}px`;
	}

	let viewingAt = $derived(
		recap?.viewing === undefined
			? -1
			: recap.entries.findIndex((entry) => entry.index === recap.viewing)
	);
	let viewing = $derived(viewingAt === -1 ? undefined : recap?.entries[viewingAt]);
</script>

<div class="page">
	<!-- A past slide open from the recap sits on the plain background, so the
	     flood steps aside while it is. -->
	<div class="below" class:flooded={celebrate && !viewing} {@attach measureSign}>
		<NiceBackground pinned={false} flood={celebrate && !viewing ? floodFrom : undefined}>
			<div class="stack">
				<!-- On the page's own background, so with the recap below it the header
				     reads as one, and a right answer colours the whole screen. -->
				<Topbar {name} {score} {celebrate} />
				{#if recap}
					<RecapStrip {recap} pending={pendingVerdict} {celebrate} />
				{/if}
				{#if !viewing}
					{@render belowTopbar?.()}
				{/if}
				<div class="body">
					{#if viewing}
						<RecapView
							entry={viewing}
							previous={recap?.entries[viewingAt - 1]}
							next={recap?.entries[viewingAt + 1]}
							onview={(index) => recap?.view(index)}
							onback={() => recap?.view(undefined)}
						/>
					{:else if centered}
						<div class="center">
							{@render children()}
						</div>
					{:else}
						{@render children()}
					{/if}
				</div>
			</div>
		</NiceBackground>
	</div>
	{#if celebrate && earned > 0}
		<PointsFlight points={earned} />
	{/if}
</div>

<style>
	.page {
		position: relative;
		height: 100%;
		display: flex;
		flex-direction: column;
	}

	.below {
		flex: 1;
		min-height: 0;
	}

	/* The words go white as the colour passes under them, and stay. */
	.flooded {
		animation: on-colour 240ms 60ms both;
	}

	@keyframes on-colour {
		to {
			color: #fff;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.flooded {
			animation: none;
			color: #fff;
		}
	}

	/* A tablet or a laptop shows larger text and controls, not a phone's in the middle of an
	   empty screen. A phone stays at 1em, on its side too. */
	.stack {
		height: 100%;
		font-size: clamp(1em, min(2.6vw, 2.25vh), 1.6em);
		display: flex;
		flex-direction: column;
	}

	.body {
		flex: 1;
		min-height: 0;
	}

	.center {
		height: 100%;
		display: flex;
		justify-content: center;
		align-items: center;
	}
</style>
