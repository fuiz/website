<script lang="ts">
	import { onMount } from 'svelte';
	import { fade } from 'svelte/transition';
	import * as m from '$lib/paraglide/messages.js';
	import LoadingCircle from './LoadingCircle.svelte';

	/** A dropped connection that is back at once needs no note, seen or heard. */
	const BLIP_MS = 700;
	let shown = $state(false);

	// Added to a box that is already there, as screen readers skip one that arrives full.
	onMount(() => {
		const timer = setTimeout(() => {
			shown = true;
		}, BLIP_MS);
		return () => clearTimeout(timer);
	});
</script>

<!-- Over the game rather than in place of it: the screen everyone was on stays up, and
     picks up where it was once the connection is back. -->
<div class={{ note: shown }} role="status" out:fade|global={{ duration: 120 }}>
	{#if shown}
		<span class="spinner"><LoadingCircle borderWidth={2} /></span>
		{m.reconnecting()}
	{/if}
</div>

<style>
	.note {
		position: fixed;
		z-index: 10;
		/* at the bottom, as the top holds the game code and the player's name */
		inset-block-end: calc(0.8em + var(--safe-bottom));
		left: var(--safe-left);
		right: var(--safe-right);
		margin-inline: auto;
		width: max-content;
		max-width: calc(100% - var(--safe-x) - 2em);
		box-sizing: border-box;
		display: flex;
		align-items: center;
		gap: 0.5em;
		padding: 0.35em 0.9em;
		border-radius: 2em;
		background: var(--on-surface);
		color: var(--surface);
		font-weight: 500;
		animation: appear var(--appear) var(--ease-out);
	}

	.spinner {
		flex: none;
		height: 0.9em;
		aspect-ratio: 1;
	}

	@keyframes appear {
		from {
			opacity: 0;
		}
	}
</style>
