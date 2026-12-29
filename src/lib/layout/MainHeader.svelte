<script lang="ts">
	import { resolve } from '$app/paths';
	import Header from '$lib/layout/Header.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime';
	import DarkModeSwitcher from '$lib/ui/DarkModeSwitcher.svelte';
	import FancyAnchorButton from '$lib/ui/FancyAnchorButton.svelte';
	import LanguageSwitcher from '$lib/ui/LanguageSwitcher.svelte';
	import LibraryBooks from '~icons/ui/books';
	import DrawingPencil from '~icons/ui/drawing-pencil';
	import StadiaController from '~icons/ui/gamepad';
	import Mug from '~icons/ui/mug';

	let { showLibrary = false, selfHosted = false } = $props();
</script>

<header>
	<Header />
	<nav>
		<div>
			<FancyAnchorButton href={resolve(localizeHref('/create'))}>
				<span class="a">
					<DrawingPencil height="1.2em" aria-hidden="true" />
					<span>{m.create()}</span>
				</span>
			</FancyAnchorButton>
		</div>
		<div>
			<FancyAnchorButton href={resolve(localizeHref('/play'))}>
				<span class="a">
					<StadiaController height="1.2em" aria-hidden="true" />
					<span>{m.play()}</span>
				</span>
			</FancyAnchorButton>
		</div>
		{#if showLibrary}
			<div>
				<FancyAnchorButton href={resolve(localizeHref('/library'))}>
					<span class="a">
						<LibraryBooks height="1.2em" aria-hidden="true" />
						<span>{m.library()}</span>
					</span>
				</FancyAnchorButton>
			</div>
		{/if}
		{#if !selfHosted}
			<div>
				<FancyAnchorButton href="https://opencollective.com/beyond-expiry/projects/fuiz">
					<span class="a">
						<Mug height="1.2em" aria-hidden="true" />
						<span>{m.donate()}</span>
					</span>
				</FancyAnchorButton>
			</div>
		{/if}
	</nav>
	<div class="switchers">
		<LanguageSwitcher id="mainheader" />
		<DarkModeSwitcher />
	</div>
</header>

<style>
	header {
		position: relative;
		display: flex;
		align-items: center;
		padding: 0.5em 1em;

		@media (max-width: 820px) {
			flex-direction: column;
			align-items: stretch;
		}

		gap: 0.3em;
	}

	nav {
		margin-inline-start: auto;
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		align-items: center;
		gap: 0.3em;
	}

	/* The buttons have room around them to be tapped; pulled out by it, so the icons and
	   not their boxes line up with the edge of the page. */
	.switchers {
		display: flex;
		align-items: center;
		--icon-pad: 0.3em;
		margin-inline-end: -0.4em;
	}

	/* On one line on a small laptop too, in any language. */
	@media (max-width: 1050px) {
		nav {
			flex-wrap: nowrap;
			font-size: min(1em, 1.85vw);
		}
	}

	/* Below that the switchers go in the logo's row and the buttons in one of their own. */
	@media (max-width: 820px) {
		.switchers {
			position: absolute;
			inset-block-start: 0.6em;
			inset-inline-end: 1em;
		}

		nav {
			width: 100%;
			margin: 0;
			display: grid;
			grid-template-columns: repeat(4, auto);
			font-size: min(1em, 2.4vw);
		}
	}

	/* On a phone, two even rows of two. */
	@media (max-width: 600px) {
		nav {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			font-size: min(1em, 4.4vw);
		}

		/* An odd one, as where there is no library, takes a row of its own */
		nav > div:last-child:nth-child(odd) {
			grid-column: 1 / -1;
		}
	}

	/* A phone set to large text has no room for them beside the logo. */
	@media (max-width: 19em) {
		.switchers {
			position: static;
			justify-content: center;
			margin: 0;
		}
	}

	@media print {
		nav,
		.switchers {
			display: none;
		}
	}

	.a {
		display: flex;
		font-family: var(--alternative-font);
		white-space: nowrap;
		align-items: center;
		justify-content: center;
		gap: 0.2em;
		padding: 0.2em;
	}

	/* A long word may use the padding, but not shrink the icon to a dot. */
	.a :global(svg) {
		flex-shrink: 0;
	}
</style>
