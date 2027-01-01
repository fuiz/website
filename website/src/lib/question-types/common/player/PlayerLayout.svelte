<script module lang="ts">
	/** The game whose screens this page has shown. */
	let shownGame: string | undefined;
</script>

<script lang="ts">
	import { leave } from '$lib/animation/leave';
	import { getRecap, type RecapVerdict } from '$lib/feedback/recap/context';
	import RecapStrip from '$lib/feedback/recap/RecapStrip.svelte';
	import RecapView from '$lib/feedback/recap/RecapView.svelte';
	import NiceBackground from '$lib/layout/NiceBackground.svelte';
	import Topbar from './Topbar.svelte';
	import { getPlayerGame } from '$lib/question-types/common/player/game';
	import { getPractice } from '$lib/question-types/common/player/practice';
	import PracticeBar from './PracticeBar.svelte';
	import PracticeNext from './PracticeNext.svelte';

	let {
		name,
		score = undefined,
		centered = false,
		pendingVerdict,
		celebrate = false,
		leaves = pendingVerdict !== undefined,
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
		 * correct colour from the screen's `.placard`, and the recap strip takes
		 * the streak.
		 */
		celebrate?: boolean;
		/** Whether it fades off the next screen, as it does after an answer. */
		leaves?: boolean;
		belowTopbar?: import('svelte').Snippet;
		children: import('svelte').Snippet;
	} = $props();

	const recap = getRecap();
	const practice = getPractice();

	// The first screen after a refresh is there as it was left, without its entrance.
	const gameCode = getPlayerGame()?.code;
	const settled = gameCode !== undefined && gameCode !== shownGame;
	$effect(() => {
		shownGame = gameCode;
	});

	// Where the colour floods from: the middle of the sign.
	let floodFrom = $state<string>();

	// Measured again on coming back from a past slide, which sets the sign
	// aside while it is open.
	function measureSign(node: HTMLElement) {
		if (!celebrate || viewing) return;
		const sign = node.querySelector('.placard')?.getBoundingClientRect();
		if (!sign) return;
		const box = node.getBoundingClientRect();
		const x = sign.left + sign.width / 2 - box.left;
		const y = sign.top + sign.height / 2 - box.top;
		floodFrom = `calc(${x}px + var(--beyond-left)) calc(${y}px + var(--beyond-top))`;
	}

	let viewingAt = $derived(
		recap?.viewing === undefined
			? -1
			: recap.entries.findIndex((entry) => entry.index === recap.viewing)
	);
	let viewing = $derived(viewingAt === -1 ? undefined : recap?.entries[viewingAt]);
</script>

<div class={['page', { settled }]} out:leave|global={{ when: () => leaves && !recap?.locked }}>
	<!-- A past slide open from the recap sits on the plain background, so the
	     flood steps aside while it is. -->
	<div class={['below', { flooded: celebrate && !viewing }]} {@attach measureSign}>
		<NiceBackground pinned={false} flood={celebrate && !viewing ? floodFrom : undefined}>
			<div class="stack">
				<!-- On the page's own background, so with the recap below it the header
				     reads as one, and a right answer colours the whole screen. -->
				{#if practice}
					<PracticeBar {practice} />
				{:else}
					<Topbar {name} {score} />
				{/if}
				<!-- In practice only once a question is answered, as nothing there runs out. -->
				{#if recap && (!practice || practice.next)}
					<RecapStrip {recap} pending={pendingVerdict} {celebrate} />
				{/if}
				{#if !viewing}
					{@render belowTopbar?.()}
				{/if}
				<main class="body">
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
				</main>
				{#if practice?.next && !viewing}
					<PracticeNext next={practice.next} onColour={celebrate} />
				{/if}
			</div>
		</NiceBackground>
	</div>
</div>

<style>
	.page {
		--beyond: 1;
		position: relative;
		height: 100%;
		display: flex;
		flex-direction: column;
	}

	/* On its way out, over the next screen. By the attribute and not a style set for it: when
	   messages come in a burst, the same screen may be wanted again before it is gone. */
	.page:global([inert]) {
		position: fixed;
		inset: var(--safe);
		z-index: 5;
	}

	/* What plays once is over; pulses and dialogs are left alone. */
	.settled :global(:not(svg *, dialog *)) {
		animation-duration: 0s !important;
		animation-delay: 0s !important;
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

	/* On its side with the text set large, a phone would show the sign and nothing of what was
	   answered, so on the screens after an answer they go next to each other. */
	@media (max-height: 20rem) and (min-width: 25rem) and (min-aspect-ratio: 3 / 2) {
		.body :global([data-keep='group']) {
			display: grid;
			grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
			align-items: center;
			justify-items: center;
			gap: 0 1em;
		}

		.body :global([data-keep='group'] > :first-child) {
			grid-area: 1 / 1 / span 5;
			/* In sight beside a card that runs past the screen. */
			align-self: start;
			position: sticky;
			top: 0;
			flex-direction: column;
			gap: 0.5em;
			text-align: center;
		}

		.body :global([data-keep='group'] > :not(:first-child)) {
			grid-column: 2;
		}

		.body :global([data-keep='group'] > :nth-child(n + 3)) {
			margin-top: 0.6em;
		}
	}

	.center {
		height: 100%;
		display: flex;
		justify-content: center;
		align-items: center;
	}
</style>
