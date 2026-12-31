<script lang="ts">
	import type { Snippet } from 'svelte';
	import Footer from './Footer.svelte';
	import Header from './Header.svelte';
	import NiceBackground from './NiceBackground.svelte';

	let {
		children,
		bar,
		centered = false
	}: {
		children?: Snippet;
		/** What stands beside the logo, up to the other edge of the page */
		bar?: Snippet;
		/** For one narrow column in the middle, with the logo above it */
		centered?: boolean;
	} = $props();
</script>

<NiceBackground>
	<div class={['page', { centered }]}>
		<header class={{ 'page-width': !centered }}>
			<Header short={bar !== undefined} />
			{@render bar?.()}
		</header>
		<main class={{ 'page-width': !centered }}>
			{@render children?.()}
		</main>
		<footer>
			<Footer />
		</footer>
	</div>
</NiceBackground>

<style>
	/* Going from a short page to a long one doesn't push everything aside for the scroll bar. */
	:global(html):has(.page) {
		scrollbar-gutter: stable;
	}

	.page {
		height: 100%;
		display: flex;
		flex-direction: column;
		box-sizing: border-box;
	}

	/* The logo is where the main page has it */
	header {
		--above: 0.85rem;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.6em 0.9em;
		min-height: calc(2.75rem + 2 * var(--above));
		padding-block: var(--above);
	}

	/* The name of the page, which may have the one it belongs to before it */
	header :global(:is(h1:not(.here), .crumbs)) {
		position: relative;
		margin: 0;
		padding-inline-start: 0.55em;
		border-inline-start: 2px solid var(--outline);
		font-family: var(--alternative-font);
		/* Letters as tall as the logo's, on the same line */
		font-size: 1.445em;
		font-weight: 700;
		line-height: 1.2;
		transform: translateY(1.7px);
	}

	.centered {
		padding-top: 0.5em;
		gap: 0.5em;
	}

	header:not(.page-width) {
		justify-content: center;
		min-height: 0;
		padding: 0;
	}

	@media (width <= 43.75rem) {
		header {
			column-gap: 0.55em;
			min-height: calc(40px + 2 * var(--above));
		}

		header :global(:is(h1:not(.here), .crumbs)) {
			padding: 0;
			border: none;
			font-size: 1.4em;
		}

		/* An arrow and the name take the whole bar, as in an app */
		header:has(> :global(.crumbs)) > :global(.row) {
			display: none;
		}
	}

	main {
		flex: 1;
		width: 100%;
	}

	footer {
		width: 100%;
		margin-top: 0.5em;
	}

	.centered footer {
		margin-top: 0;
	}

	@media print {
		footer {
			display: none;
		}
	}
</style>
