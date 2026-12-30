<script lang="ts">
	import { nativeLanguageName } from '$lib/contentLanguages';
	import { chooseLocale, localesByName } from '$lib/localeStrategies';
	import * as m from '$lib/paraglide/messages.js';
	import { getLocale, type Locale } from '$lib/paraglide/runtime.js';
	import Language from '~icons/ui/globe';
	import IconButton from './IconButton.svelte';

	let popoverElement = $state<HTMLElement>();

	let { up = false, id }: { up?: boolean; id: string } = $props();

	function handleLanguageSelect(lang: Locale) {
		chooseLocale(lang);
		popoverElement?.hidePopover();
	}
</script>

<div>
	<IconButton alt={m.language()} popovertarget={id}>
		<Language style="anchor-name: --lang-{id}" />
	</IconButton>

	<div {id} bind:this={popoverElement} popover="auto" class={{ up }} style:position-anchor="--lang-{id}">
		<ul>
			{#each localesByName as lang (lang)}
				{const current = $derived(getLocale() === lang)}
				<li>
					<button type="button"
						class={{ current }}
						lang={lang}
						aria-current={current ? 'true' : undefined}
						onclick={() => handleLanguageSelect(lang)}
					>
						{nativeLanguageName(lang)}
					</button>
				</li>
			{/each}
		</ul>
	</div>
</div>

<style>
	[popover] {
		position: fixed;
		position-area: bottom span-left;
		background: var(--surface-container-high);
		/* Only visible in forced-colors mode, where the fill is dropped. */
		border: 1px solid transparent;
		border-radius: 0.7em;
		padding: 0;
		margin: 0.15em;
		color: inherit;
		inset: unset;
		/* On a phone neither side of the button has room for both columns. */
		position-try-fallbacks:
			flip-block, flip-inline, flip-block flip-inline, bottom span-all, top span-all;
		box-shadow:
			0 1px 3px color-mix(in srgb, var(--shadow-color) 12%, transparent),
			0 8px 24px color-mix(in srgb, var(--shadow-color) 24%, transparent);
	}

	[popover].up {
		position-area: top span-left;
	}

	[popover]:dir(rtl) {
		position-area: bottom span-right;
	}

	[popover]:dir(rtl).up {
		position-area: top span-right;
	}

	[popover]::backdrop {
		background-color: transparent;
	}

	ul {
		list-style: none;
		margin: 0;
		padding: 0.3em;
		display: grid;
		grid-template-columns: auto auto;
		/* Only zoomed in is a screen too short for the whole list. */
		max-height: calc(100dvh - var(--safe-y) - 5em);
		overflow: auto;
	}

	/* A phone on its side is short but has the width for a third column. */
	@media (max-height: 26em) and (min-width: 34em) {
		ul {
			grid-template-columns: auto auto auto;
		}
	}

	/* Both columns have to fit the narrowest phones. */
	@media (max-width: 22em) {
		ul {
			font-size: 0.8em;
		}
	}

	/* A phone set to large text has room for one, and not for all of its length. */
	@media (max-width: 19em) {
		[popover] {
			position-try-order: most-height;
			max-height: calc(100% - 0.3em);
			box-sizing: border-box;
			overflow: auto;
		}

		ul {
			grid-template-columns: auto;
			max-height: none;
		}
	}

	li {
		display: block;
	}

	button {
		appearance: none;
		display: flex;
		align-items: center;
		width: 100%;
		text-align: start;
		font: inherit;
		color: inherit;
		background: none;
		border: 1px solid transparent;
		border-radius: 0.4em;
		padding: 0.3em 0.5em;
		line-height: 1.4;
		cursor: pointer;
		white-space: nowrap;
		text-transform: capitalize;
		transition:
			background-color var(--quick) var(--ease-out),
			border-color var(--quick) var(--ease-out);
	}

	button:hover {
		background: var(--hover);
	}

	button.current {
		background: var(--selected);
		font-weight: 700;
	}
</style>
