<script lang="ts">
	import { getLook } from '$lib/presentation.svelte';
	import { symbolFor } from '$lib/symbols';
	import FancyButton from '$lib/ui/FancyButton.svelte';

	let {
		index,
		onclick
	}: {
		index: number;
		onclick?: (() => void) | undefined;
	} = $props();

	const look = getLook();
	let symbol = $derived(symbolFor(look.symbols, index));
</script>

<div class="wrapper" data-keep="answer-{index}">
	<FancyButton active={onclick !== undefined} {onclick} palette={index} height="100%">
		<span class="content" data-spoken>
			<span class="icon">
				<symbol.icon title={symbol.label()} height="100%" width="100%" />
			</span>
		</span>
	</FancyButton>
</div>

<style>
	.wrapper {
		min-height: 0;
		box-sizing: border-box;
	}

	.content {
		height: 100%;
		width: 100%;
		min-height: 1.5em;
		display: flex;
		align-items: center;
		justify-content: center;
		box-sizing: border-box;
	}

	.icon {
		aspect-ratio: 1;
		max-height: 65%;
		max-width: 65%;
		display: flex;
		align-items: center;
		height: 100%;
		box-sizing: border-box;
	}
</style>
