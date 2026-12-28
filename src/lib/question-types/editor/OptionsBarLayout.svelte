<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * The per-slide settings rail. It sits beside the editor on a desktop and
	 * turns into a grid above it on a phone, so every option stays in view.
	 */
	let { children }: { children: Snippet } = $props();
</script>

<div class="options-container">
	<div class="options">
		{@render children()}
	</div>
</div>

<style>
	.options {
		width: 11em;
		display: flex;
		flex-direction: column;
		gap: 0.4em;
		padding: 0.4em;
		background: var(--surface-container-low);
		height: 100%;
		box-sizing: border-box;
	}

	@media only screen and (max-width: 900px) {
		.options {
			width: auto;
			display: grid;
			grid-template-columns: repeat(auto-fit, minmax(min(11em, 50% - 0.2em), 1fr));
			align-items: end;
		}
	}
</style>
