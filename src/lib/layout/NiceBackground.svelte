<script lang="ts">
	import type { Snippet } from 'svelte';
	import blueberry from '$lib/assets/icons/blueberry.svg';
	import kiwi from '$lib/assets/icons/kiwi.svg';
	import orange from '$lib/assets/icons/orange.svg';
	import strawberry from '$lib/assets/icons/strawberry.svg';

	let {
		flood = undefined,
		pinned = true,
		children
	}: {
		/**
		 * Where to flood the background with the correct colour from, as a CSS
		 * position, for a right answer. The colour spreads out from there and
		 * stays, the fruit showing through it light.
		 */
		flood?: string;
		/**
		 * Fixed to the screen, so the fruit stay the same size and in the same place
		 * however long the page is and as it scrolls. Off where the background only
		 * covers part of the screen, and the flood is placed within that part.
		 */
		pinned?: boolean;
		children?: Snippet;
	} = $props();
</script>

{#snippet pattern()}
	<!-- Decoration only, so screen readers skip it -->
	<div class="pattern" aria-hidden="true">
		<div class="card-container strawberry">
			<img src={strawberry} alt="" />
		</div>
		<div class="card-container blueberry">
			<img src={blueberry} alt="" />
		</div>
		<div class="card-container kiwi">
			<img src={kiwi} alt="" />
		</div>
		<div class="card-container orange">
			<img src={orange} alt="" />
		</div>
	</div>
{/snippet}

<div class="root">
	<div class="backdrop" class:pinned>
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
		inset: 0;
		position: absolute;
		overflow: hidden;
		z-index: -1;
	}

	/* The large viewport, not inset: 0, so the fruit don't resize as a phone's address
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

	/* On the colour the fruit go light. */
	.flood .pattern {
		opacity: 12%;
		filter: brightness(0) invert(1);
	}

	@keyframes flood {
		from {
			clip-path: circle(0 at var(--origin));
		}
		to {
			clip-path: circle(150% at var(--origin));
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

	.card-container img {
		height: 100%;
		width: 100%;
	}

	.strawberry {
		transform: scale(1) translate(0%, 0%) rotate(0.0625turn);
	}

	.blueberry {
		transform: scale(1) translate(0%, -25%) rotate(-0.0625turn);
	}

	.kiwi {
		transform: scale(1) translate(-25%, 12.5%) rotate(-0.0625turn);
	}

	.orange {
		transform: scale(1) translate(12.5%, -25%) rotate(0.0625turn);
	}
</style>
