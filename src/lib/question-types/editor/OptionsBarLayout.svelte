<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * The per-slide settings rail. It sits beside the editor on a desktop and
	 * turns into a grid above it on a phone, so every option stays in view.
	 */
	let { children }: { children: Snippet } = $props();
</script>

<div class="options">
	{@render children()}
</div>

<style>
	.options {
		display: flex;
		flex-direction: column;
		gap: 0.4em;
		padding: 0.4em;
		box-sizing: border-box;
	}

	@media only screen and (max-width: 900px) {
		.options {
			display: grid;
			grid-template-columns: repeat(auto-fit, minmax(min(9em, 50% - 0.2em), 1fr));
			align-items: end;
		}

		/* Rows as even as they can be, rather than one option left over. Each option is
		   a button and its popover, so five of them are ten children. */
		.options:has(> :global(:nth-child(10))) {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}

	@media only screen and (max-width: 50em) {
		.options:has(> :global(:nth-child(8))):not(:has(> :global(:nth-child(10)))) {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	@media only screen and (max-width: 30em) {
		/* Names and values that take a second line would leave the rows uneven. */
		.options {
			--select-wrap: nowrap;
		}

		.options > :global(:is(.trigger, .helped)) {
			font-size: 0.9em;
		}

		.options:has(> :global(:nth-child(10))) {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}

		/* An odd one out takes the whole last row, rather than leaving a hole beside it */
		.options > :global(.trigger:nth-child(4n + 1):nth-last-child(2)) {
			grid-column: 1 / -1;
		}
	}
</style>
