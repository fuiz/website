<script lang="ts">
	import GameScores from '$lib/landing/GameScores.svelte';
</script>

<div class="scores"><GameScores /></div>

<style>
	.scores {
		margin: 1.1em 0 1.3em;
		font-size: 0.75em;
	}

	/* Narrower than on the main page, so without the third phone */
	@media (width > 43.75rem) {
		.scores :global(.game) {
			grid-template-columns: minmax(0, 2.2fr) repeat(2, minmax(0, 1fr));
		}

		.scores :global(.game > :last-child) {
			display: none;
		}
	}
</style>
