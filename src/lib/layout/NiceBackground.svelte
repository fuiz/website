<script lang="ts">
	import type { Snippet } from 'svelte';
	import { getLook } from '$lib/presentation.svelte';

	let {
		flood = undefined,
		pinned = true,
		children
	}: {
		/**
		 * Where to flood the background with the correct colour from, as a CSS
		 * position, for a right answer. The colour spreads out from there and
		 * stays, the symbols showing through it light.
		 */
		flood?: string;
		/**
		 * Fixed to the screen, so the symbols stay the same size and in the same place
		 * however long the page is and as it scrolls. Off where the background only
		 * covers part of the screen, and the flood is placed within that part. A page that
		 * does fill the screen sets --beyond, so that it goes on behind a phone's camera.
		 */
		pinned?: boolean;
		children?: Snippet;
	} = $props();

	const look = getLook();
</script>

{#snippet pattern()}
	<!-- Decoration only, so screen readers skip it -->
	<div class="pattern" aria-hidden="true">
		{#each look.symbols.symbols.slice(0, 4) as { icon: Icon }, corner (corner)}
			<div class="card-container"><Icon /></div>
		{/each}
	</div>
{/snippet}

<div class="root">
	<div class={['backdrop', { pinned }]}>
		{@render pattern()}
		{#if flood}
			<div class="flood" style:--origin={flood} aria-hidden="true">
				{@render pattern()}
			</div>
		{/if}
	</div>
	<div class="content">
		{@render children?.()}
	</div>
</div>

<style>
	.root {
		height: 100%;
		position: relative;
	}

	.backdrop {
		background-color: var(--surface);
		--beyond-top: calc(var(--beyond, 0) * var(--safe-top));
		--beyond-left: calc(var(--beyond, 0) * var(--safe-left));
		inset: calc(-1 * var(--beyond-top)) calc(var(--beyond, 0) * -1 * var(--safe-right))
			calc(var(--beyond, 0) * -1 * var(--safe-bottom)) calc(-1 * var(--beyond-left));
		position: absolute;
		overflow: hidden;
		z-index: -1;
	}

	/* The large viewport, not inset: 0, so the symbols don't resize as a phone's address
	   bar slides away on scrolling */
	.backdrop.pinned {
		position: fixed;
		inset: 0 0 auto;
		height: 100lvh;
	}

	.pattern {
		display: flex;
		flex-wrap: wrap;
		opacity: 4%;
		color: #000000;
		height: 100%;
		width: 100%;
	}

	.content {
		height: 100%;
	}

	.flood {
		position: absolute;
		inset: 0;
		background: var(--correct);
		animation: flood 600ms var(--ease-out) both;
	}

	/* On the colour the symbols go light. */
	.flood .pattern {
		opacity: 12%;
		color: #ffffff;
	}

	@keyframes flood {
		from {
			clip-path: circle(0 at var(--origin));
		}
		to {
			clip-path: circle(120% at var(--origin));
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.flood {
			animation: none;
		}
	}

	.card-container {
		height: 50%;
		width: 50%;
	}

	.card-container :global(svg) {
		height: 100%;
		width: 100%;
	}

	.card-container:nth-child(1) {
		transform: scale(1) translate(0%, 0%) rotate(0.0625turn);
	}

	.card-container:nth-child(2) {
		transform: scale(1) translate(0%, -25%) rotate(-0.0625turn);
	}

	.card-container:nth-child(3) {
		transform: scale(1) translate(-25%, 12.5%) rotate(-0.0625turn);
	}

	.card-container:nth-child(4) {
		transform: scale(1) translate(12.5%, -25%) rotate(0.0625turn);
	}

	@media print {
		.backdrop {
			display: none;
		}
	}
</style>
