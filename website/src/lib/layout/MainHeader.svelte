<script lang="ts">
	import { resolve } from '$app/paths';
	import GameCode from '$lib/landing/GameCode.svelte';
	import Header from '$lib/layout/Header.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime';
	import DarkModeSwitcher from '$lib/ui/DarkModeSwitcher.svelte';
	import LanguageSwitcher from '$lib/ui/LanguageSwitcher.svelte';
	import LibraryBooks from '~icons/ui/books';
	import Mug from '~icons/ui/mug';

	let { showLibrary = false, selfHosted = false } = $props();
</script>

<header>
	<div class="logo"><Header /></div>
	<nav>
		{#if showLibrary}
			<a href={resolve(localizeHref('/library'))}>
				<LibraryBooks height="1.2em" width="1.2em" aria-hidden="true" />
				<span class="name">{m.library()}</span>
			</a>
		{/if}
		{#if !selfHosted}
			<a href="https://opencollective.com/beyond-expiry/projects/fuiz">
				<Mug height="1.2em" width="1.2em" aria-hidden="true" />
				<span class="name">{m.donate()}</span>
			</a>
		{/if}
	</nav>
	<div class="code"><GameCode /></div>
	<div class="switchers">
		<LanguageSwitcher id="mainheader" />
		<DarkModeSwitcher />
	</div>
</header>

<style>
	header {
		display: flex;
		align-items: center;
		gap: 0.8em 1.2em;
		padding-block: 0.8em;
	}

	.logo {
		margin-inline-end: auto;
	}

	nav {
		display: flex;
		align-items: center;
		gap: 0.6em;
	}

	a {
		display: flex;
		align-items: center;
		gap: 0.4em;
		padding: 0.5em;
		border-radius: 0.5em;
		color: inherit;
		font-weight: 600;
		text-decoration: none;
		white-space: nowrap;
		transition: background-color var(--quick) var(--ease-out);
	}

	a:hover {
		background: var(--hover);
	}

	a:focus-visible {
		outline: 2px solid var(--on-surface);
	}

	.code {
		flex: 0 1 14em;
		min-width: 0;
		height: 2.6em;
	}

	/* The buttons have room around them to be tapped; pulled out by it, so the icons and
	   not their boxes line up with the edge of the page. */
	.switchers {
		display: flex;
		align-items: center;
		gap: 0.4em;
		--icon-pad: 0.35em;
		margin-inline-end: -0.35em;
	}

	/* The names go before anything wraps, but are still read out. */
	@media (width <= 60rem) {
		.name {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}
	}

	/* On a phone the code is what most came to type, and has a line to itself. */
	@media (width <= 43.75rem) {
		header {
			flex-wrap: wrap;
			gap: 0.7em 0.1em;
		}

		nav {
			gap: 0.1em;
		}

		.switchers {
			gap: 0.1em;
		}

		.code {
			order: 1;
			flex: 1 0 100%;
			height: 3em;
		}
	}

	@media print {
		nav,
		.code,
		.switchers {
			display: none;
		}
	}
</style>
