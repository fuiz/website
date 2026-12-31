<script lang="ts">
	import NiceBackground from '$lib/layout/NiceBackground.svelte';
	import Topbar from './Topbar.svelte';
	import {
		type BindableGameInfo,
		getHostResponses,
		type ResponseSummary,
		type SharedGameInfo
	} from './types';

	let {
		bindableGameInfo = $bindable(),
		gameInfo,
		onlock,
		onnext,
		responses = undefined,
		extraControls,
		long = false,
		scrolls = long,
		children
	}: {
		bindableGameInfo: BindableGameInfo;
		gameInfo: SharedGameInfo;
		onlock?: (locked: boolean) => void;
		onnext?: () => void;
		responses?: ResponseSummary;
		extraControls?: import('svelte').Snippet;
		/** Whether the slide runs on past the bottom of the screen. The whole screen then
		 *  scrolls like any page, the top bar with it. */
		long?: boolean;
		/** Whether the screen may scroll, should the slide turn out too long for it. */
		scrolls?: boolean;
		children: import('svelte').Snippet;
	} = $props();

	const inGame = getHostResponses() !== undefined;

	// What makes a slide long is below the screen, so scroll some of it into view.
	function revealBelow(column: HTMLElement) {
		if (!long) return;
		const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
		column.scrollBy({ top: column.clientHeight / 2, behavior: still ? 'auto' : 'smooth' });
	}
</script>

<div class={['root', { filling: inGame }]}>
	<!-- The background sits behind the top bar too, so it shows around the floating pill.
	     Not pinned to the screen, as the home page shows a slide inside a card. -->
	<NiceBackground pinned={false}>
		<div class={['column', { scrolls }]} {@attach revealBelow}>
			<Topbar
				bind:bindableGameInfo
				{gameInfo}
				{onlock}
				{onnext}
				{responses}
				{extraControls}
			/>
			<!-- The home page shows a slide too, but that page has its own main part -->
			<svelte:element this={inGame ? 'main' : 'div'} class="layout">
				{@render children()}
			</svelte:element>
		</div>
	</NiceBackground>
</div>

<style>
	.root {
		height: 100%;
		container-type: size;
		/* What is on its way to its place never brings up a scroll bar. */
		overflow: clip;
	}

	/* What is cut off at its edges is cut off at those of the screen. */
	.root.filling {
		--beyond: 1;
		box-sizing: border-box;
		height: calc(100% + var(--safe-y));
		margin: calc(-1 * var(--safe-top)) calc(-1 * var(--safe-right)) calc(-1 * var(--safe-bottom))
			calc(-1 * var(--safe-left));
		padding: var(--safe);
	}

	.column {
		height: 100%;
		display: flex;
		flex-direction: column;
	}

	.column.scrolls {
		overflow: hidden auto;
	}

	/* What scrolls goes on to the edges of the screen as well. */
	.filling .column.scrolls {
		box-sizing: border-box;
		position: relative;
		top: calc(-1 * var(--safe-top));
		height: calc(100% + var(--safe-y));
		margin-left: calc(-1 * var(--safe-left));
		margin-right: calc(-1 * var(--safe-right));
		padding: var(--safe);
	}

	/* The slide grows with the screen, so a projector shows larger text and not just
	   more empty space. The top bar is mostly for the host and grows less. */
	.layout {
		font-size: clamp(1em, min(1.5625cqw, 2.78cqh), 4em);
		flex: 1;
		min-height: 0;
		display: flex;
		flex-direction: column;
	}
</style>
