<script lang="ts">
	import { onMount } from 'svelte';
	import * as m from '$lib/paraglide/messages.js';
	import IconButton from '$lib/ui/IconButton.svelte';
	import CloseFullscreen from '~icons/material-symbols/close-fullscreen';
	import OpenInFull from '~icons/material-symbols/open-in-full';

	let fullscreen = $state(false);
	/** iPhones have no full screen for pages, and some embedded pages aren't allowed it. */
	let available = $state(false);

	let { fullscreenElement = undefined }: { fullscreenElement?: HTMLElement } = $props();

	onMount(() => {
		const update = () => {
			fullscreen = document.fullscreenElement !== null;
		};
		document.addEventListener('fullscreenchange', update);
		available = document.fullscreenEnabled === true;
		if (available) update();
		return () => document.removeEventListener('fullscreenchange', update);
	});

	async function toggle() {
		if (fullscreen) {
			await document.exitFullscreen();
		} else {
			await (fullscreenElement || document.documentElement).requestFullscreen();
		}
	}
</script>

{#if available}
	<IconButton onclick={toggle} alt={fullscreen ? m.exit_fullscreen() : m.enter_fullscreen()}>
		{#if fullscreen}
			<CloseFullscreen />
		{:else}
			<OpenInFull />
		{/if}
	</IconButton>
{/if}
