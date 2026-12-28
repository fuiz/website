<script lang="ts">
	import NiceBackground from '$lib/layout/NiceBackground.svelte';
	import Topbar from './Topbar.svelte';
	import type { BindableGameInfo, ResponseSummary, SharedGameInfo } from './types';

	let {
		bindableGameInfo = $bindable(),
		gameInfo,
		onlock,
		onnext,
		responses = undefined,
		extraControls,
		children
	}: {
		bindableGameInfo: BindableGameInfo;
		gameInfo: SharedGameInfo;
		onlock?: (locked: boolean) => void;
		onnext?: () => void;
		responses?: ResponseSummary;
		extraControls?: import('svelte').Snippet;
		children: import('svelte').Snippet;
	} = $props();

	let fullscreenElement = $state<HTMLElement>();
</script>

<div bind:this={fullscreenElement} class="root">
	<!-- The background sits behind the top bar too, so it shows around the floating pill.
	     Not pinned to the screen, as the home page shows a slide inside a card. -->
	<NiceBackground pinned={false}>
		<div class="column">
			<Topbar
				bind:bindableGameInfo
				{gameInfo}
				{fullscreenElement}
				{onlock}
				{onnext}
				{responses}
				{extraControls}
			/>
			<div class="layout">
				{@render children()}
			</div>
		</div>
	</NiceBackground>
</div>

<style>
	.root {
		height: 100%;
		container-type: size;
	}

	.column {
		height: 100%;
		display: flex;
		flex-direction: column;
	}

	/* The slide grows with the screen, so a projector shows larger text and not just
	   more empty space. The top bar is mostly for the host and grows less. */
	.layout {
		font-size: clamp(1em, min(1.5625cqw, 2.78cqh), 2.4em);
		flex: 1;
		min-height: 0;
		display: flex;
		flex-direction: column;
	}
</style>
