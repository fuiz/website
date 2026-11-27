<script lang="ts">
	import { onMount } from 'svelte';

	let { audioUrl, volumeOn }: { audioUrl: string; volumeOn: boolean } = $props();

	// `volume` only exists as a DOM property, so server-rendered <audio autoplay> would
	// start at full volume before hydration. Only create the element in the browser.
	let mounted = $state(false);
	onMount(() => {
		mounted = true;
	});
</script>

{#if mounted}
	<audio autoplay loop src={audioUrl} volume={volumeOn ? 1 : 0}></audio>
{/if}

<style>
	audio {
		display: none;
	}
</style>
