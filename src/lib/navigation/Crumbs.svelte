<script lang="ts">
	import type { Snippet } from 'svelte';
	import ArrowBack from '~icons/ui/arrow-left';
	import TitleLink from './TitleLink.svelte';

	/**
	 * Where a page is: the one it belongs to, then itself, for the bar beside the logo.
	 * A phone has no room for both, so there it is an arrow and the page itself.
	 */
	let {
		parent,
		href,
		onclick = undefined,
		title = undefined,
		lang = undefined,
		heading = true,
		children
	}: {
		/** The name of the page this one belongs to */
		parent: string;
		/** Already resolved */
		href: string;
		onclick?: (event: MouseEvent) => void;
		title?: string;
		/** The language of the title, when it isn't the site's */
		lang?: string;
		/** Not where the page has a heading of its own */
		heading?: boolean;
		/** In place of the title, for one that can be changed */
		children?: Snippet;
	} = $props();
</script>

<div class="crumbs">
	<nav>
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved by the caller -->
		<a {href} {onclick}>
			<span class="arrow"><ArrowBack height="1.1em" width="1.1em" aria-hidden="true" /></span>
			<span class="parent" dir="auto">{parent}</span>
		</a>
	</nav>
	<span class="slash" aria-hidden="true">/</span>
	{#if children}
		<div class="here">{@render children()}</div>
	{:else}
		<svelte:element
			this={heading ? 'h1' : 'span'}
			class="here name"
			dir="auto"
			{lang}
			{title}
			data-transition="title">{title}<TitleLink {href} {onclick} /></svelte:element
		>
	{/if}
</div>

<style>
	.crumbs {
		display: flex;
		align-items: baseline;
		gap: 0.4em;
		/* A long name is cut, and doesn't take a line of its own */
		flex: 1 1 0;
		min-width: 0;
	}

	nav {
		flex: none;
		max-width: 14em;
	}

	a {
		display: block;
		/* Room for the fill under the pointer, without more distance */
		padding: 0.15em 0.3em;
		margin: -0.15em -0.3em;
		border-radius: 0.35em;
		color: color-mix(in srgb, var(--on-surface) 68%, transparent);
		text-decoration: none;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		transition:
			background var(--quick) var(--ease-out),
			color var(--quick) var(--ease-out);
	}

	a:where(:hover, :focus-visible) {
		background: var(--hover);
		color: var(--on-surface);
	}

	a:focus-visible {
		outline: 2px solid var(--primary-ink);
		outline-offset: 1px;
	}

	.arrow {
		display: none;
	}

	.slash {
		color: color-mix(in srgb, var(--on-surface) 40%, transparent);
	}

	.slash:dir(rtl) {
		transform: scaleX(-1);
	}

	.here {
		flex: 0 1 auto;
		min-width: 0;
		margin: 0;
		font: inherit;
	}

	.name {
		position: relative;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		/* Not cut where letters reach below the line */
		padding-block: 0.15em;
		margin-block: -0.15em;
	}

	@media (width <= 43.75rem) {
		.crumbs {
			align-items: flex-start;
			gap: 0.5em;
		}

		nav {
			max-width: none;
		}

		a {
			color: inherit;
			padding: 0.3em;
			margin: -0.3em;
			/* Up to the name, which does the same */
			padding-inline-end: 0.5em;
			margin-inline-end: -0.5em;
		}

		.arrow {
			display: flex;
			align-items: center;
			height: 1.2em;
		}

		/* back points the other way where text runs right to left */
		a:dir(rtl) .arrow {
			transform: scaleX(-1);
		}

		/* Still read out */
		.parent {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}

		.slash {
			display: none;
		}

		/* There is nowhere to point at to see the rest of it */
		.name {
			white-space: normal;
			overflow-wrap: anywhere;
		}
	}

	@media print {
		nav,
		.slash {
			display: none;
		}
	}
</style>
