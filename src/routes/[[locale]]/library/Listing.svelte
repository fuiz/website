<script lang="ts">
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { navigating } from '$app/state';
	import { localizedLanguageName, nativeLanguageName } from '$lib/contentLanguages';
	import LoadingCircle from '$lib/feedback/LoadingCircle.svelte';
	import { GRADE_ORDER, gradeLabel } from '$lib/gradeLabels';
	import { isBrowsing, type LibraryQuery, libraryQueryString } from '$lib/libraryQuery';
	import * as m from '$lib/paraglide/messages.js';
	import { getLocale, localizeHref } from '$lib/paraglide/runtime';
	import { subjectStyle } from '$lib/subjectStyle';
	import type { PublishedFuiz } from '$lib/types';
	import { subjects } from '$lib/types';
	import Chip from '$lib/ui/Chip.svelte';
	import Textfield from '$lib/ui/Textfield.svelte';
	import { debounce } from '$lib/util';
	import GhostIcon from '~icons/custom/ghost';
	import ChevronRight from '~icons/material-symbols/chevron-right';
	import Close from '~icons/material-symbols/close';
	import Community from '~icons/material-symbols/diversity-1';
	import Search from '~icons/material-symbols/search';
	import Translate from '~icons/material-symbols/translate';
	import type { LibraryRow } from './+page.server';
	import FilterMenu from './FilterMenu.svelte';
	import OnlinePublised from './OnlinePublised.svelte';

	let {
		query,
		availableLanguages,
		rows,
		results,
		total
	}: {
		query: LibraryQuery;
		availableLanguages: string[];
		/** Rows by subject when browsing, otherwise null and the results are a grid */
		rows: LibraryRow[] | null;
		results: PublishedFuiz[];
		total: number;
	} = $props();

	const locale = getLocale();
	const libraryPath = resolve(localizeHref('/library'));
	const queryString = (next: LibraryQuery) => libraryQueryString(next, locale, availableLanguages);

	/** The library URL for the current query with some of it changed */
	const hrefWith = (change: Partial<LibraryQuery>) =>
		`${libraryPath}${queryString({ ...query, term, ...change })}`;

	function navigate(change: Partial<LibraryQuery>, replaceState = false) {
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- the path is resolved above
		goto(hrefWith(change), { replaceState, keepFocus: true, noScroll: true });
	}

	// What is typed in the search box. The URL follows it after a pause, and it
	// follows the URL when that changes some other way (back, a link).
	let term = $state(untrack(() => query.term));
	let sentTerm = untrack(() => query.term);
	$effect(() => {
		const fromUrl = query.term;
		if (fromUrl !== sentTerm) {
			sentTerm = fromUrl;
			term = fromUrl;
		}
	});
	const sendTerm = debounce(() => {
		sentTerm = term;
		navigate({ term }, true);
	}, 400);
	$effect(() => {
		if (term !== sentTerm) untrack(sendTerm);
	});

	let loading = $derived(
		navigating.to !== null && navigating.to.url.pathname === navigating.from?.url.pathname
	);

	/** Fuizzes from "load more", after the first page */
	let more = $state<PublishedFuiz[]>([]);
	let loadingMore = $state(false);
	/** Changes with every new set of results, so a late "load more" answer for an old one is dropped */
	let generation = 0;
	$effect(() => {
		void results;
		generation++;
		more = [];
		loadingMore = false;
	});

	async function loadMore(offset: number) {
		const current = generation;
		loadingMore = true;
		// the language is always given, since the endpoint's locale can differ from the page's
		const search = queryString(query);
		const extra = `lang=${encodeURIComponent(query.languages.join(',') || 'all')}&offset=${offset}`;
		const page: { results: PublishedFuiz[] } | undefined = await fetch(
			`${resolve(localizeHref('/library/search'))}${search ? `${search}&` : '?'}${extra}`
		)
			.then((res) => (res.ok ? res.json() : undefined))
			.catch(() => undefined);
		if (current !== generation) return;
		loadingMore = false;
		if (page) more = [...more, ...page.results];
	}

	const formatCount = (n: number) => new Intl.NumberFormat(locale).format(n);

	const toggle = <T>(list: T[], value: T) =>
		list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

	/** The filter's one value, or its name and how many are picked */
	const pillLabel = (name: string, picked: string[], show: (v: string) => string = (v) => v) =>
		picked.length === 0
			? name
			: picked.length === 1
				? show(picked[0])
				: `${name} · ${picked.length}`;

	const languageName = (code: string) => localizedLanguageName(code, locale);

	let langQuery = $state('');
	let filteredLanguages = $derived.by(() => {
		const q = langQuery.toLowerCase().trim();
		return availableLanguages
			.map((code) => ({ code, label: languageName(code), native: nativeLanguageName(code) }))
			.filter(
				(l) =>
					!q ||
					l.label.toLowerCase().includes(q) ||
					l.native.toLowerCase().includes(q) ||
					l.code.includes(q)
			)
			.sort((a, b) => a.label.localeCompare(b.label));
	});

	let filtered = $derived(!isBrowsing(query));
	/** Tiles name their language unless every result is in the same one */
	let showLanguage = $derived(query.languages.length !== 1);
	let list = $derived([...results, ...more]);
</script>

{#snippet rowHeading(row: LibraryRow)}
	{@const style = subjectStyle(row.subject ?? undefined)}
	<div class="row-head">
		<h2>
			<span class="row-icon" class:community={!row.subject} style:--hue={style.hue}>
				{#if row.subject}
					<style.icon height="1em" width="1em" />
				{:else}
					<Community height="1em" width="1em" />
				{/if}
			</span>
			{row.subject ?? m.community()}
		</h2>
		<!-- eslint-disable svelte/no-navigation-without-resolve -- hrefWith resolves the path -->
		<a
			class="see-all"
			href={hrefWith(row.subject ? { subjects: [row.subject] } : { community: true })}
		>
			{m.see_all({ count: formatCount(row.total) })}
			<ChevronRight height="1.1em" width="1.1em" />
		</a>
		<!-- eslint-enable svelte/no-navigation-without-resolve -->
	</div>
{/snippet}

<div class="page">
	<header class="hero">
		<h1>{m.library()}</h1>
		<p class="tagline">{m.community_made_desc()}</p>
		<div class="search">
			<Textfield
				id="search"
				required={false}
				disabled={false}
				bind:value={term}
				placeholder={m.search()}
			/>
		</div>
		<div class="filterbar">
			<FilterMenu
				id="filter-language"
				label={pillLabel(m.all_languages(), query.languages, languageName)}
				active
			>
				<div class="menu-body">
					{#if availableLanguages.length > 8}
						<label class="lang-search">
							<Search height="1em" width="1em" />
							<input
								type="text"
								placeholder={m.search()}
								aria-label={m.search()}
								bind:value={langQuery}
								autocomplete="off"
							/>
						</label>
					{/if}
					<div class="chips">
						{#if !langQuery}
							<Chip
								size="sm"
								selected={query.languages.length === 0}
								onclick={() => navigate({ languages: [] })}
							>
								<Translate height="1em" width="1em" />
								{m.all_languages()}
							</Chip>
						{/if}
						{#each filteredLanguages as { code, label } (code)}
							<Chip
								size="sm"
								selected={query.languages.includes(code)}
								onclick={() => navigate({ languages: toggle(query.languages, code) })}
							>
								{label}
							</Chip>
						{:else}
							<div class="menu-empty">{m.no_language_matches({ query: langQuery })}</div>
						{/each}
					</div>
				</div>
			</FilterMenu>
			<FilterMenu
				id="filter-subject"
				label={pillLabel(m.subject(), query.subjects)}
				active={query.subjects.length > 0}
			>
				<div class="chips">
					{#each subjects as subject (subject)}
						<Chip
							size="sm"
							selected={query.subjects.includes(subject)}
							onclick={() => navigate({ subjects: toggle(query.subjects, subject) })}
						>
							{subject}
						</Chip>
					{/each}
				</div>
			</FilterMenu>
			<FilterMenu
				id="filter-grade"
				label={pillLabel(m.grade(), query.grades, gradeLabel)}
				active={query.grades.length > 0}
			>
				<div class="chips">
					{#each GRADE_ORDER as grade (grade)}
						<Chip
							size="sm"
							selected={query.grades.includes(grade)}
							onclick={() => navigate({ grades: toggle(query.grades, grade) })}
						>
							{gradeLabel(grade)}
						</Chip>
					{/each}
				</div>
			</FilterMenu>
			<button
				type="button"
				class="toggle"
				class:active={query.community}
				aria-pressed={query.community}
				title={m.community_fuiz_desc()}
				onclick={() => navigate({ community: !query.community })}
			>
				<Community height="1.1em" width="1.1em" />
				{m.community()}
			</button>
			{#if filtered}
				<!-- eslint-disable svelte/no-navigation-without-resolve -- hrefWith resolves the path -->
				<a
					class="clear"
					href={hrefWith({ term: '', subjects: [], grades: [], community: false })}
				>
					<Close height="1em" width="1em" />
					{m.clear_filters()}
				</a>
				<!-- eslint-enable svelte/no-navigation-without-resolve -->
			{/if}
		</div>
	</header>

	<section class="results" class:loading>
		{#if rows}
			{#each rows as row (row.subject)}
				<section class="row-section">
					{@render rowHeading(row)}
					<div class="row">
						{#each row.fuizzes as fuiz (fuiz.storage_id)}
							<OnlinePublised data={fuiz} {showLanguage} subject={row.subject ?? undefined} />
						{/each}
					</div>
				</section>
			{:else}
				{@render empty()}
			{/each}
		{:else if list.length}
			<div class="results-heading">
				{m.results_shown_of_total({ shown: formatCount(list.length), total: formatCount(total) })}
			</div>
			<div class="grid">
				{#each list as fuiz (fuiz.storage_id)}
					<OnlinePublised
						data={fuiz}
						{showLanguage}
						subject={query.subjects.find((s) => fuiz.subjects.includes(s))}
					/>
				{/each}
			</div>
			{#if list.length < total}
				<div class="more">
					<button
						type="button"
						class="load-more"
						disabled={loadingMore}
						onclick={() => loadMore(list.length)}
					>
						{#if loadingMore}
							<span class="spinner"><LoadingCircle /></span>
						{:else}
							{m.load_more()}
						{/if}
					</button>
				</div>
			{/if}
		{:else}
			{@render empty()}
		{/if}
	</section>
</div>

{#snippet empty()}
	<div class="state">
		<GhostIcon height="min(20vh, 60vw)" width="min(20vh, 60vw)" title={m.nothing()} />
		<div>{m.nothing()}</div>
	</div>
{/snippet}

<style>
	.page {
		max-width: 110ch;
		margin: 0 auto;
		padding: 0 0.6em 2em;
	}

	.hero {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.6em;
		padding: 2em 0 1.5em;
		text-align: center;
	}

	.hero h1 {
		margin: 0;
		font-family: var(--alternative-font);
		font-size: clamp(2em, 5vw, 2.75em);
		line-height: 1.1;
		letter-spacing: -0.01em;
	}

	.tagline {
		margin: 0;
		max-width: 50ch;
		opacity: 0.75;
		line-height: 1.4;
	}

	.search {
		width: 100%;
		max-width: 50ch;
		margin-top: 0.5em;
	}

	.filterbar {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		align-items: center;
		gap: 0.5em;
		margin-top: 0.3em;
	}

	.toggle,
	.clear {
		appearance: none;
		font: inherit;
		color: inherit;
		display: inline-flex;
		align-items: center;
		gap: 0.3em;
		padding: 0.3em 0.75em;
		border: 1px solid var(--outline);
		border-radius: 0.6em;
		background: none;
		cursor: pointer;
		text-decoration: none;
		transition: background 100ms ease-out;
	}

	.toggle:where(:hover, :focus-visible),
	.clear:where(:hover, :focus-visible) {
		background: var(--hover);
	}

	.toggle.active {
		border-color: transparent;
		background: var(--secondary-container);
		color: var(--on-secondary-container);
	}

	.clear {
		border-color: transparent;
		opacity: 0.8;
	}

	.menu-body {
		display: flex;
		flex-direction: column;
		gap: 0.5em;
	}

	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 0.3em;
	}

	.lang-search {
		display: flex;
		align-items: center;
		gap: 0.35em;
		padding: 0.3em 0.5em;
		border: 1px solid var(--outline);
		border-radius: 0.4em;
		color: color-mix(in srgb, var(--on-surface) 60%, transparent);
	}

	.lang-search input {
		appearance: none;
		flex: 1;
		font: inherit;
		font-size: 0.9em;
		color: var(--on-surface);
		background: transparent;
		border: none;
		outline: none;
		padding: 0;
		min-width: 0;
	}

	.menu-empty {
		font-size: 0.85em;
		opacity: 0.6;
		padding: 0.4em;
	}

	.results {
		min-width: 0;
		transition: opacity 150ms ease-out;
	}

	.results.loading {
		opacity: 0.5;
	}

	.row-section + .row-section {
		margin-top: 1.6em;
	}

	.row-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1em;
		margin-bottom: 0.6em;
	}

	.row-head h2 {
		display: flex;
		align-items: center;
		gap: 0.45em;
		margin: 0;
		font-family: var(--alternative-font);
		font-size: 1.25em;
	}

	.row-icon {
		display: inline-grid;
		place-items: center;
		width: 1.6em;
		height: 1.6em;
		border-radius: 0.5em;
		background: color-mix(in oklch, oklch(0.7 0.13 var(--hue)) 30%, var(--surface-container-high));
		color: color-mix(in oklch, oklch(0.65 0.16 var(--hue)) 75%, var(--on-surface));
	}

	.row-icon.community {
		background: var(--primary);
		color: var(--on-primary);
	}

	.see-all {
		display: inline-flex;
		align-items: center;
		gap: 0.25em;
		flex-shrink: 0;
		padding: 0.25em 0.5em 0.25em 0.7em;
		border-radius: 0.6em;
		color: inherit;
		font-size: 0.9em;
		text-decoration: none;
		opacity: 0.8;
		transition:
			background 100ms ease-out,
			opacity 100ms ease-out;
	}

	.see-all:where(:hover, :focus-visible) {
		background: var(--hover);
		opacity: 1;
	}

	.row {
		display: grid;
		grid-auto-flow: column;
		grid-auto-columns: min(13em, 70%);
		gap: 0.7em;
		overflow-x: auto;
		padding-bottom: 0.5em;
		scroll-snap-type: x mandatory;
		scrollbar-width: thin;
		scrollbar-color: var(--outline) transparent;
	}

	.row > :global(*) {
		scroll-snap-align: start;
	}

	.results-heading {
		font-size: 0.9em;
		opacity: 0.7;
		margin: 0 0 0.6em;
	}

	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(12em, 100%), 1fr));
		gap: 0.7em;
	}

	.state {
		display: flex;
		flex-direction: column;
		justify-content: center;
		align-items: center;
		opacity: 0.7;
		min-height: 12em;
		gap: 0.4em;
	}

	.spinner {
		height: 1.2em;
		width: 1.2em;
	}

	.more {
		display: flex;
		justify-content: center;
		margin-top: 1em;
	}

	.load-more {
		font: inherit;
		font-family: var(--alternative-font);
		font-weight: 600;
		background: var(--surface);
		color: inherit;
		border: 1px solid var(--outline);
		border-radius: 0.5em;
		padding: 0.45em 1.4em;
		min-width: 12ch;
		min-height: 2.4em;
		cursor: pointer;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		transition:
			border-color 120ms ease-out,
			background 120ms ease-out;
	}

	.load-more:where(:hover, :focus-visible) {
		border-color: var(--primary);
		outline: none;
	}

	.load-more:disabled {
		cursor: progress;
	}
</style>
