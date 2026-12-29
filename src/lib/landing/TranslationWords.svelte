<script lang="ts">
	import { nativeLanguageName } from '$lib/contentLanguages';
	import { chooseLocale, localesByName } from '$lib/localeStrategies';
	import * as m from '$lib/paraglide/messages.js';
	import { getLocale, locales } from '$lib/paraglide/runtime';
	import Code from '~icons/material-symbols/code-rounded';
	import { LocaleCycle } from './localeCycle.svelte';
	import ShowcaseButton from './ShowcaseButton.svelte';
	import TranslatedTitle from './TranslatedTitle.svelte';

	// "Well Translated", shown rather than claimed: the title steps through
	// every language Fuiz ships in, and the languages are a line of plain words
	// underneath, the one on show in full ink. Pointing at one holds the title
	// in it; choosing one switches the site to it.
	const cycle = new LocaleCycle();
	const current = getLocale();
	const count = locales.length.toLocaleString(current);
</script>

<section class="words" {@attach cycle.run}>
	<TranslatedTitle center shown={cycle.shown} />
	<p>{m.well_translated_desc({ count })}</p>
	<ul>
		{#each localesByName as locale (locale)}
			<li>
				<button
					type="button"
					class:shown={locale === cycle.shown}
					aria-current={locale === current ? 'true' : undefined}
					lang={locale}
					onclick={() => chooseLocale(locale)}
					{...cycle.preview(locale)}
				>
					{nativeLanguageName(locale)}
				</button>
			</li>
		{/each}
	</ul>
	<!-- Where the translations are, for whoever takes up "Help translate it" -->
	<div class="help">
		<ShowcaseButton
			href="https://gitlab.com/fuiz/website/-/tree/main/messages"
			icon={Code}
			label={m.view_on_gitlab()}
			palette={4}
		/>
	</div>
</section>

<style>
	.words {
		/* Every language takes fonts for its own script, three quarters of all the page
		   needs, so they wait until the section is near. */
		content-visibility: auto;
		/* Only a height: a width held open too made the whole page wider than a phone. Close to
		   its real one, or going back to the page lands beside where it was left. */
		contain-intrinsic-size: auto none auto 18.2em;
		display: grid;
		justify-items: center;
		gap: 0.8em;
		max-width: 40em;
		margin: auto;
		padding: 5em 1.5em;
		text-align: center;
	}

	@media (width <= 50em) {
		.words {
			padding-block: 4em;
		}
	}

	@media (width <= 30em) {
		.words {
			contain-intrinsic-size: auto none auto 27.5em;
		}
	}

	p {
		margin: 0;
		max-width: 38ch;
		font-size: 1.1em;
		line-height: 1.4;
		text-wrap: balance;
		opacity: 0.8;
	}

	ul {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.1em 0.6em;
		margin: 1.6em 0 0;
		padding: 0;
		list-style: none;
	}

	button {
		padding: 0.2em 0.3em;
		border: none;
		border-radius: 0.3em;
		background: none;
		font: inherit;
		font-weight: 600;
		/* As in the language menu: some languages write their own name in lower case */
		text-transform: capitalize;
		/* A set line height, so a name drawn from a taller fallback font, like
		   Arabic, doesn't make its line taller than the rest. */
		line-height: 1.3;
		/* Faint as a solid mix rather than see-through, so joined scripts don't
		   darken where their letters overlap. */
		color: color-mix(in srgb, var(--on-surface) 68%, var(--surface));
		cursor: pointer;
		transition: color var(--quick) var(--ease-out);
	}

	button:focus-visible {
		outline: 2px solid var(--on-surface);
	}

	.help {
		margin-top: 1.2em;
		font-size: 1.1em;
	}

	button.shown {
		color: var(--on-surface);
	}

	button[aria-current='true'] {
		text-decoration: underline 0.12em;
		text-underline-offset: 0.3em;
	}
</style>
