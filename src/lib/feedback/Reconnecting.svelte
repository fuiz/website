<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import LoadingCircle from './LoadingCircle.svelte';
</script>

<!-- Over the game rather than in place of it: the screen everyone was on stays up, and
     picks up where it was once the connection is back. -->
<div class="note" role="status">
	<span class="spinner"><LoadingCircle borderWidth={2} /></span>
	{m.reconnecting()}
</div>

<style>
	.note {
		position: fixed;
		z-index: 10;
		/* at the bottom, as the top holds the game code and the player's name */
		inset-block-end: calc(0.8em + env(safe-area-inset-bottom));
		inset-inline: 0;
		margin-inline: auto;
		width: max-content;
		max-width: calc(100% - 2em);
		box-sizing: border-box;
		display: flex;
		align-items: center;
		gap: 0.5em;
		padding: 0.35em 0.9em;
		border-radius: 2em;
		background: var(--on-surface);
		color: var(--surface);
		font-weight: 700;
		/* A dropped connection that is back at once needs no note. */
		animation: appear 200ms 700ms backwards;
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
