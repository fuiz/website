<script lang="ts">
	import type { Snippet } from 'svelte';
	import Footer from './Footer.svelte';
	import Header from './Header.svelte';
	import NiceBackground from './NiceBackground.svelte';

	let { children }: { children?: Snippet } = $props();
</script>

<NiceBackground>
	<div class="page">
		<header>
			<Header />
		</header>
		<main>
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
		padding: 0.5em 0 0;
		gap: 0.5em;
		box-sizing: border-box;
	}

	header {
		display: flex;
		justify-content: center;
	}

	main {
		flex: 1;
		width: 100%;
	}

	footer {
		width: 100%;
	}

	@media print {
		footer {
			display: none;
		}
	}
</style>
