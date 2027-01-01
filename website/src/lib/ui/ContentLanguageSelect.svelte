<script lang="ts">
	import {
		CONTENT_LANGUAGES,
		localizedLanguageName,
		matchesLanguage,
		nativeLanguageName
	} from '$lib/language/contentLanguages';
	import * as m from '$lib/paraglide/messages.js';
	import { getLocale } from '$lib/paraglide/runtime.js';
	import Language from '~icons/ui/globe';
	import SelectMenu from './SelectMenu.svelte';
	import SelectOption from './SelectOption.svelte';
	import SelectSearch from './SelectSearch.svelte';
	import SelectTrigger from './SelectTrigger.svelte';

	let {
		value = $bindable(),
		id
	}: {
		value: string;
		id: string;
	} = $props();

	let query = $state('');
	let menu = $state<SelectMenu>();

	let entries = $derived(
		CONTENT_LANGUAGES.map((code) => ({
			code,
			en: localizedLanguageName(code, getLocale()),
			native: nativeLanguageName(code)
		}))
	);

	let filtered = $derived(
		entries
			.filter((l) => matchesLanguage(query, l.code, getLocale()))
			.sort((a, b) => a.en.localeCompare(b.en, getLocale()))
	);

	function pick(code: string) {
		value = code;
		menu?.close();
	}
</script>

<SelectTrigger
	value={nativeLanguageName(value)}
	capitalize
	ariaLabel={`${m.language()}: ${nativeLanguageName(value)}`}
	popovertarget={id}
>
	{#snippet leading()}
		<Language height="1.1em" />
	{/snippet}
</SelectTrigger>

<SelectMenu bind:this={menu} {id} label={m.language()} wide onclose={() => (query = '')}>
	<SelectSearch bind:value={query} onenter={() => filtered.length && pick(filtered[0].code)} />
	<div class="languages">
		{#each filtered as { code, en, native } (code)}
			<SelectOption selected={value === code} onclick={() => pick(code)}>
				<span class="native" lang={code}>{native}</span>
				{#if en.toLowerCase() !== native.toLowerCase()}
					<span class="english">{en}</span>
				{/if}
			</SelectOption>
		{:else}
			<div class="empty">{m.no_language_matches({ query })}</div>
		{/each}
	</div>
</SelectMenu>

<style>
	.languages {
		min-width: min(18em, 100vw - var(--safe-x) - 3em);
		/* Ten of them, none cut in half */
		max-height: calc(10 * (2em + 2px));
		margin-top: 0.3em;
		overflow: auto;
	}

	.native {
		text-transform: capitalize;
	}

	.english {
		font-size: 0.8em;
		opacity: 0.6;
	}

	.empty {
		padding: 0.6em 0.5em;
		font-size: 0.85em;
		opacity: 0.6;
		text-align: center;
	}
</style>
