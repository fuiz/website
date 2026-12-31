<script lang="ts">
	import { onMount } from 'svelte';
	import * as m from '$lib/paraglide/messages.js';
	import IconButton from '$lib/ui/IconButton.svelte';
	import OpenInFull from '~icons/ui/full-screen';
	import CloseFullscreen from '~icons/ui/leave-full-screen';

	/** iPhones have no full screen for pages, and some embedded pages aren't allowed it. */
	let available = $state(false);

	let { fullscreenElement = undefined }: { fullscreenElement?: HTMLElement } = $props();

	/** What fills the screen now, if anything does. */
	let filling = $state<Element | null>();
	const fullscreen = $derived(Boolean(filling));

	onMount(() => {
		available = document.fullscreenEnabled === true;
	});

	async function toggle() {
		if (fullscreen) {
			await document.exitFullscreen();
		} else {
			await (fullscreenElement || document.documentElement).requestFullscreen();
		}
	}
</script>

<svelte:document bind:fullscreenElement={filling} />

{#if available}
	<IconButton onclick={toggle} alt={fullscreen ? m.exit_fullscreen() : m.enter_fullscreen()}>
		{#if fullscreen}
			<CloseFullscreen />
		{:else}
			<OpenInFull />
		{/if}
	</IconButton>
{/if}
