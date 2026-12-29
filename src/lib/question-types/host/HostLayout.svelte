<script lang="ts">
	import { getContext } from 'svelte';
	import NiceBackground from '$lib/layout/NiceBackground.svelte';
	import Topbar from './Topbar.svelte';
	import {
		type BindableGameInfo,
		HOST_RESPONSES,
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

	const inGame = getContext(HOST_RESPONSES) !== undefined;

	// What makes a slide long is below the screen, so scroll some of it into view.
	function revealBelow(column: HTMLElement) {
		if (!long) return;
		const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
		column.scrollBy({ top: column.clientHeight / 2, behavior: still ? 'auto' : 'smooth' });
	}
</script>

<div class="root">
	<!-- The background sits behind the top bar too, so it shows around the floating pill.
	     Not pinned to the screen, as the home page shows a slide inside a card. -->
	<NiceBackground pinned={false}>
		<div class="column" class:scrolls {@attach revealBelow}>
			<Topbar
				bind:bindableGameInfo
				{gameInfo}
				{onlock}
				{onnext}
				{responses}
				{extraControls}
			/>
			<!-- The home page shows a slide too, but that page has its own main part -->
			<div class="layout" role={inGame ? 'main' : undefined}>
				{@render children()}
			</div>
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

	.column {
		height: 100%;
		display: flex;
		flex-direction: column;
	}

	.column.scrolls {
		overflow: hidden auto;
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
