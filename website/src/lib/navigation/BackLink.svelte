<script lang="ts">
	import type { Snippet } from 'svelte';
	import ArrowBack from '~icons/ui/arrow-left';

	/** The way back to the page this one belongs to, which it names. */
	let {
		href,
		onclick = undefined,
		children
	}: {
		/** Already resolved */
		href: string;
		onclick?: (event: MouseEvent) => void;
		children: Snippet;
	} = $props();
</script>

<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved by the caller -->
<a {href} {onclick}>
	<ArrowBack height="1.1em" width="1.1em" aria-hidden="true" />
	{@render children()}
</a>

<style>
	a {
		display: inline-flex;
		align-items: center;
		gap: 0.35em;
		padding-block: 0.3em;
		padding-inline: 0.4em 0.6em;
		margin-inline-start: -0.4em;
		border-radius: 0.5em;
		color: inherit;
		text-decoration: none;
		opacity: 0.8;
		transition:
			background var(--quick) var(--ease-out),
			opacity var(--quick) var(--ease-out);
	}

	a:where(:hover, :focus-visible) {
		background: var(--hover);
		opacity: 1;
	}

	a:focus-visible {
		outline: 2px solid var(--primary-ink);
		outline-offset: 1px;
	}

	/* back points the other way where text runs right to left */
	a:dir(rtl) :global(svg) {
		transform: scaleX(-1);
	}

	@media print {
		a {
			display: none;
		}
	}
</style>
