<script lang="ts">
	import {
		CONTENT_LANGUAGES,
		localizedLanguageName,
		matchesLanguage,
		nativeLanguageName
	} from '$lib/contentLanguages';
	import * as m from '$lib/paraglide/messages.js';
	import { getLocale } from '$lib/paraglide/runtime.js';
	import { composes } from '$lib/typing';
	import SelectTrigger from '$lib/ui/SelectTrigger.svelte';
	import Language from '~icons/material-symbols/language';
	import Search from '~icons/material-symbols/search';

	let {
		value = $bindable(),
		id
	}: {
		value: string;
		id: string;
	} = $props();

	let query = $state('');
	let popoverEl = $state<HTMLElement>();
	let searchInput = $state<HTMLInputElement>();

	let entries = $derived(
		CONTENT_LANGUAGES.map((code) => ({
			code,
			en: localizedLanguageName(code, getLocale()),
			native: nativeLanguageName(code)
		}))
	);

	let filtered = $derived.by(() => {
		return entries
			.filter((l) => matchesLanguage(query, l.code, getLocale()))
			.sort((a, b) => a.en.localeCompare(b.en, getLocale()));
	});

	function pick(code: string) {
		value = code;
		query = '';
		popoverEl?.hidePopover();
	}
</script>

<SelectTrigger
	value={nativeLanguageName(value)}
	ariaLabel={`${m.language()}: ${nativeLanguageName(value)}`}
	popovertarget={id}
	anchorName={id}
>
	{#snippet leading()}
		<Language height="1.1em" />
	{/snippet}
</SelectTrigger>

<div
	{id}
	bind:this={popoverEl}
	popover="auto"
	class="popover"
	style:position-anchor="--{id}"
	ontoggle={(e) => {
		if ((e as ToggleEvent).newState === 'open') {
			searchInput?.focus();
			popoverEl?.querySelector('.current')?.scrollIntoView({ block: 'nearest' });
		} else {
			query = '';
		}
	}}
>
	<div class="search">
		<Search height="1.1em" width="1.1em" />
		<input
			bind:this={searchInput}
			type="text"
			placeholder={m.search()}
			aria-label={m.search()}
			bind:value={query}
			autocomplete="off"
			onkeydown={(e) => {
				if (e.key !== 'Enter' || composes(e)) return;
				// Enter picks the language found rather than submitting the form this is in
				e.preventDefault();
				if (query.trim() && filtered.length) pick(filtered[0].code);
			}}
		/>
	</div>
	<ul>
		{#each filtered as { code, en, native } (code)}
			<li>
				<button
					type="button"
					class:current={value === code}
					aria-current={value === code ? 'true' : undefined}
				 onclick={() => pick(code)}>
					<span class="native" lang={code}>{native}</span>
					{#if en.toLowerCase() !== native.toLowerCase()}
						<span class="english">{en}</span>
					{/if}
				</button>
			</li>
		{:else}
			<li class="empty">{m.no_language_matches({ query })}</li>
		{/each}
	</ul>
</div>

<style>
	.popover {
		position: fixed;
		position-area: bottom span-left;
		background: var(--surface-container-high);
		/* Only visible in forced-colors mode, where the fill is dropped. */
		border: 1px solid transparent;
		border-radius: 0.7em;
		padding: 0;
		margin: 0.3em;
		color: inherit;
		inset: unset;
		position-try-fallbacks: flip-block, flip-inline, flip-block flip-inline;
		min-width: min(18em, 100vw - 1em);
		max-width: calc(100vw - 1em);
		box-sizing: border-box;
		box-shadow:
			0 1px 3px color-mix(in srgb, var(--shadow-color) 12%, transparent),
			0 8px 24px color-mix(in srgb, var(--shadow-color) 24%, transparent);
	}

	.popover:dir(rtl) {
		position-area: bottom span-right;
	}

	.popover::backdrop {
		background-color: transparent;
	}

	.search {
		display: flex;
		align-items: center;
		gap: 0.4em;
		padding: 0.5em 0.7em;
		border-bottom: 1px solid color-mix(in srgb, var(--on-surface) 15%, transparent);
		color: color-mix(in srgb, var(--on-surface) 60%, transparent);
	}

	.search input {
		appearance: none;
		flex: 1;
		font: inherit;
		color: inherit;
		background: transparent;
		border: none;
		outline: none;
		padding: 0;
		min-width: 0;
	}

	ul {
		list-style: none;
		margin: 0;
		padding: 0.3em;
		max-height: 20em;
		overflow: auto;
	}

	li {
		display: block;
	}

	li.empty {
		padding: 0.6em 0.5em;
		font-size: 0.85em;
		opacity: 0.6;
		text-align: center;
	}

	button {
		appearance: none;
		display: flex;
		align-items: baseline;
		gap: 0.5em;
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
		transition:
			background 100ms cubic-bezier(0.2, 0, 0, 1),
			border-color 100ms cubic-bezier(0.2, 0, 0, 1);
	}

	button:hover {
		background: var(--hover);
	}

	button.current {
		background: var(--selected);
		font-weight: 700;
	}

	.native {
		text-transform: capitalize;
	}

	.english {
		font-size: 0.8em;
		opacity: 0.6;
	}
</style>
