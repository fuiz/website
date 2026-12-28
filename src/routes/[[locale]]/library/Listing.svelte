<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { navigating } from '$app/state';
	import { localizedLanguageName, nativeLanguageName } from '$lib/contentLanguages';
	import LoadingCircle from '$lib/feedback/LoadingCircle.svelte';
	import { GRADE_ORDER, gradeLabel } from '$lib/gradeLabels';
	import {
		isBrowsing,
		type LibraryQuery,
		type LibraryRow,
		libraryQueryString
	} from '$lib/libraryQuery';
	import * as m from '$lib/paraglide/messages.js';
	import { getLocale, localizeHref } from '$lib/paraglide/runtime';
	import { subjectIcon, subjectLabel, subjectsByLabel } from '$lib/subjectStyle';
	import type { PublishedFuiz } from '$lib/types';
	import Card from '$lib/ui/Card.svelte';
	import Chip from '$lib/ui/Chip.svelte';
	import Textfield from '$lib/ui/Textfield.svelte';
	import { debounce } from '$lib/util';
	import GhostIcon from '~icons/custom/ghost';
	import ChevronRight from '~icons/material-symbols/chevron-right';
	import Close from '~icons/material-symbols/close';
	import Community from '~icons/material-symbols/diversity-1';
	import Search from '~icons/material-symbols/search';
	import Translate from '~icons/material-symbols/translate';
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

	// Loading from the first keystroke, while the search waits for a pause in typing, until
	// the results for what is typed arrive
	let loading = $derived(
		term.trim() !== query.term.trim() ||
			(navigating.to !== null && navigating.to.url.pathname === navigating.from?.url.pathname)
	);

	/** Fuizzes from "load more", after the first page */
	let more = $state<PublishedFuiz[]>([]);
	let loadingMore = $state(false);
	/** Changes with every new set of results, so a late "load more" answer for an old one is dropped */
	let generation = 0;
	/** The results `more` follows on from. Compared rather than reset on every run, so
	    the first run, on mount, leaves alone what `restore` has put back. */
	let moreFollows = untrack(() => results);
	$effect(() => {
		if (results === moreFollows) return;
		moreFollows = results;
		generation++;
		more = [];
		loadingMore = false;
	});

	/**
	 * For the page's snapshot, so going back from a fuiz keeps what "load more" fetched.
	 * SvelteKit restores the scroll before the snapshot, when the page is still only the
	 * first page of results long, so the scroll is put back again once they are in.
	 */
	export function capture(): { more: PublishedFuiz[]; scrollY: number } {
		return { more: $state.snapshot(more), scrollY: window.scrollY };
	}
	export async function restore(saved: { more: PublishedFuiz[]; scrollY: number }) {
		if (!saved.more.length) return;
		more = saved.more;
		await tick();
		window.scrollTo(window.scrollX, saved.scrollY);
	}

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
	{@const Icon = subjectIcon(row.subject ?? undefined)}
	<h2>
		<span class="row-icon">
			{#if row.subject}
				<Icon height="1em" width="1em" />
			{:else}
				<Community height="1em" width="1em" />
			{/if}
		</span>
		{row.subject ? subjectLabel(row.subject) : m.community()}
	</h2>
{/snippet}

{#snippet seeAll(row: LibraryRow)}
	<Card
		class="see-all"
		href={hrefWith(row.subject ? { subjects: [row.subject] } : { community: true })}
	>
		<span class="see-all-arrow"><ChevronRight height="1.6em" width="1.6em" /></span>
		<span class="see-all-label">{m.see_all({ count: formatCount(row.total) })}</span>
		<span class="see-all-name">{row.subject ? subjectLabel(row.subject) : m.community()}</span>
	</Card>
{/snippet}

<div class="page">
	<header class="hero">
		<h1>{m.library()}</h1>
		<p class="tagline">{m.library_lede()}</p>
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
				label={pillLabel(m.subject(), query.subjects, subjectLabel)}
				active={query.subjects.length > 0}
			>
				<div class="chips">
					{#each subjectsByLabel() as subject (subject)}
						<Chip
							size="sm"
							selected={query.subjects.includes(subject)}
							onclick={() => navigate({ subjects: toggle(query.subjects, subject) })}
						>
							{subjectLabel(subject)}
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
							<OnlinePublised data={fuiz} {showLanguage} subject={row.subject ? null : undefined} showCommunity={row.subject !== null} />
						{/each}
						{@render seeAll(row)}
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
		<div class="ghost" aria-hidden="true"><GhostIcon height="1em" width="1em" /></div>
		<h2>{m.no_quizzes_found()}</h2>
		{#if filtered || query.languages.length > 0}
			<p>{m.no_quizzes_found_detail()}</p>
		{/if}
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
		font-size: clamp(min(2em, 9.6vw), 5vw, 2.75em);
		line-height: 1.1;
		letter-spacing: -0.01em;
	}

	.tagline {
		margin: 0;
		max-width: 50ch;
		text-wrap: balance;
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
		container-type: inline-size;
		min-width: 0;
		transition: opacity 150ms ease-out;
	}

	.results.loading {
		opacity: 0.5;
	}

	.row-section + .row-section {
		margin-top: 1.6em;
	}

	.row-section h2 {
		display: flex;
		align-items: center;
		gap: 0.45em;
		margin: 0 0 0.6em;
		font-family: var(--alternative-font);
		/* the longest subject names fit the smallest phones */
		font-size: min(1.25em, 5.6vw);
		line-height: 1.2;
	}

	/* part of the heading, in its own color */
	.row-icon {
		display: inline-flex;
		opacity: 0.55;
	}

	/* Two lines of tiles, the last one leading to the rest. How many fit depends on the
	   width, so each range hides the tiles past its second line, and the "see all" card
	   when nothing is hidden. */
	.row {
		display: grid;
		grid-template-columns: repeat(var(--columns), minmax(0, 1fr));
		gap: 0.7em;
	}

	@container (width < 36em) {
		.row {
			--columns: 2;
		}

		.row > :global(:nth-child(n + 4):nth-last-child(n + 3)),
		.row > :global(:nth-child(n + 5):not(:last-child)),
		.row > :global(.see-all:not(:nth-child(n + 6))) {
			display: none;
		}
	}

	@container (36em <= width < 49em) {
		.row {
			--columns: 3;
		}

		.row > :global(:nth-child(n + 6):nth-last-child(n + 3)),
		.row > :global(:nth-child(n + 7):not(:last-child)),
		.row > :global(.see-all:not(:nth-child(n + 8))) {
			display: none;
		}
	}

	@container (49em <= width < 62em) {
		.row {
			--columns: 4;
		}

		.row > :global(:nth-child(n + 8):nth-last-child(n + 3)),
		.row > :global(:nth-child(n + 9):not(:last-child)),
		.row > :global(.see-all:not(:nth-child(n + 10))) {
			display: none;
		}
	}

	@container (width >= 62em) {
		.row {
			--columns: 5;
		}

		.row > :global(:nth-child(n + 10):nth-last-child(n + 3)),
		.row > :global(:nth-child(n + 11):not(:last-child)),
		.row > :global(.see-all:not(:nth-child(n + 12))) {
			display: none;
		}
	}

	.row > :global(.see-all) {
		align-items: center;
		justify-content: center;
		text-align: center;
	}

	.see-all-arrow {
		display: inline-flex;
		padding: 0.5em;
		margin-bottom: 0.6em;
		border-radius: 50%;
		background: var(--secondary-container);
		color: var(--on-secondary-container);
	}

	.see-all-arrow:dir(rtl) {
		transform: scaleX(-1);
	}

	.see-all-label {
		font-weight: 600;
	}

	.see-all-name {
		font-size: 0.75em;
		opacity: 0.7;
	}

	.results-heading {
		font-size: 0.9em;
		opacity: 0.7;
		margin: 0 0 0.6em;
	}

	/* Two to a line even on a phone, like the rows. */
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(12em, 100% / 2 - 0.7em), 1fr));
		gap: 0.7em;
	}

	.state {
		display: flex;
		flex-direction: column;
		justify-content: center;
		align-items: center;
		text-align: center;
		min-height: 12em;
		gap: 0.4em;
	}

	/* The ghost of the error pages. */
	.ghost {
		display: flex;
		font-size: 5em;
		opacity: 0.25;
	}

	.state h2,
	.state p {
		margin: 0;
	}

	.state h2 {
		font-family: var(--alternative-font);
		font-size: 1.25em;
	}

	.state p {
		opacity: 0.75;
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
